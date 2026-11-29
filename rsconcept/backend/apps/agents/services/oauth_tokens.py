''' Issue short-lived MCP access and rotate Portal-only refresh credentials. '''
import re
import secrets
from datetime import timedelta

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.users.models import User

from ..models import AgentMcpGrant, AgentMcpRefreshToken, hash_api_key
from .mcp_oauth import dynamic_client_policy, grant_is_allowed
from .oauth_registration import read_registration

SCOPE_MAP = {'portal.read': 'read', 'portal.write': 'write'}
READ_LIFETIME = 24 * 60 * 60
WRITE_LIFETIME = 60 * 60
REFRESH_LIFETIME = timedelta(days=30)


def public_scope(scopes):
    ''' Serialize the Portal scopes in OAuth wire format. '''
    return ' '.join(key for key, value in SCOPE_MAP.items() if value in scopes)


def lock_consent_owner(owner_id):
    ''' Serialize updates for the account on PostgreSQL and SQLite. '''
    User.objects.filter(pk=owner_id).update(last_login=F('last_login'))


def _lifetime(scopes):
    return WRITE_LIFETIME if 'write' in scopes else READ_LIFETIME


def _response(access, scopes, seconds):
    return {'access_token': access, 'token_type': 'Bearer', 'expires_in': seconds, 'scope': public_scope(scopes)}


def _issue_refresh(grant, family, expires_at):
    credential = 'rcr_' + secrets.token_urlsafe(32)
    AgentMcpRefreshToken.objects.create(grant=grant, token_hash=hash_api_key(credential),
                                        family=family, expires_at=expires_at)
    return credential


def _refresh_enabled(config, client_id):
    if not dynamic_client_policy(config) or client_id in config['clients']:
        return False
    registration = read_registration(client_id)
    return registration is not None and registration.can_refresh


@transaction.atomic
def claim_code(config, grant, now):
    ''' Claim the code and, if registered, issue its first refresh credential atomically. '''
    access = 'rcm_' + secrets.token_urlsafe(32)
    seconds = _lifetime(grant.scopes)
    claimed = AgentMcpGrant.objects.filter(pk=grant.pk, token_hash__isnull=True, portal_revoked_at__isnull=True,
                                           code_expires_at__gt=timezone.now()).update(
        token_hash=hash_api_key(access), expires_at=now + timedelta(seconds=seconds),
    )
    if not claimed:
        return 'invalid_grant'
    response = _response(access, grant.scopes, seconds)
    if _refresh_enabled(config, grant.client_id):
        response['refresh_token'] = _issue_refresh(grant, grant.pk, now + REFRESH_LIFETIME)
    return response


def _match_refresh(item, data, now):
    grant = item.grant
    return (item.expires_at > now and grant.portal_revoked_at is None and
            data.get('resource', grant.resource) == grant.resource)


def _rotation_scopes(previous, data):
    if 'scope' not in data:
        return previous
    requested = set(data['scope'].split())
    if 'portal.read' not in requested or not requested.issubset(public_scope(previous).split()):
        return None
    return sorted(SCOPE_MAP[key] for key in requested)


def _rotate(item, scopes, now):
    seconds = min(_lifetime(scopes), int((item.expires_at - now).total_seconds()))
    if seconds <= 0:
        return 'invalid_grant'
    item.used_at = now
    item.save(update_fields=['used_at'])
    previous = item.grant
    access = 'rcm_' + secrets.token_urlsafe(32)
    # A fresh grant gives the MCP a fresh Portal-only credential. The old one keeps its original expiry.
    grant = AgentMcpGrant.objects.create(owner_id=previous.owner_id, client_id=previous.client_id,
                                         project_id=previous.project_id, resource=previous.resource,
                                         redirect_uri=previous.redirect_uri, scopes=scopes,
                                         token_hash=hash_api_key(access), expires_at=now + timedelta(seconds=seconds))
    return {**_response(access, scopes, seconds), 'refresh_token': _issue_refresh(grant, item.family, item.expires_at)}


def exchange_refresh(config, data):
    ''' Redeem one refresh credential for its original client and resource. '''
    credential = data.get('refresh_token', '')
    client_id = data.get('client_id', '')
    if not re.fullmatch(r'rcr_[A-Za-z0-9_-]{43}', credential) or not _refresh_enabled(config, client_id):
        return 'invalid_grant'
    candidates = AgentMcpRefreshToken.objects.filter(token_hash=hash_api_key(credential), grant__client_id=client_id)
    owner_id = candidates.values_list('grant__owner_id', flat=True).first()
    if owner_id is None:
        return 'invalid_grant'
    with transaction.atomic():
        lock_consent_owner(owner_id)
        item = candidates.select_related('grant__owner').first()
        now = timezone.now()
        if item is None or not _match_refresh(item, data, now):
            return 'invalid_grant'
        if item.used_at is not None:
            AgentMcpGrant.objects.filter(refresh_token__family=item.family, portal_revoked_at__isnull=True).update(
                portal_revoked_at=now,
            )
            return 'invalid_grant'
        if not grant_is_allowed(config, item.grant):
            return 'invalid_grant'
        scopes = _rotation_scopes(item.grant.scopes, data)
        return _rotate(item, scopes, now) if scopes is not None else 'invalid_scope'
