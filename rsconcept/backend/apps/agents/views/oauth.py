''' Portal-hosted OAuth authorization and token endpoints for MCP clients. '''
import base64
import hashlib
import hmac
import json
import re
import secrets
from dataclasses import dataclass, replace
from datetime import timedelta
from urllib.parse import urlencode, urlsplit, urlunsplit

from django.contrib.auth import login
from django.contrib.auth.forms import AuthenticationForm
from django.db import transaction
from django.db.models import Q
from django.http import Http404, HttpResponse, HttpResponseRedirect, JsonResponse
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt, csrf_protect
from django.views.decorators.http import require_GET, require_http_methods, require_POST
from rest_framework.request import Request

from shared.throttling import LoginRateThrottle, OAuthClientMetadataRateThrottle, OAuthClientRegistrationRateThrottle

from ..models import AgentMcpGrant, hash_api_key
from ..services import cimd, oauth_registration
from ..services.mcp_oauth import (
    DYNAMIC_CLIENT_PREFIX, PROJECT_PATTERN, authenticate_resource, cimd_policy, configuration, dynamic_client_policy,
    grant_is_allowed, portal_token, project_scopes, resource_for, safe_url,
)
from ..services.oauth_tokens import SCOPE_MAP, claim_code, exchange_refresh, lock_consent_owner, public_scope
from ..services.retention import maybe_prune_agent_logs


@dataclass(frozen=True)
class _OAuthClient:
    policy: dict
    uses_cimd: bool = False
    name: str = ''
    can_refresh: bool = False


def _config():
    config = configuration()
    if config is None:
        raise Http404()
    return config


def _redirect(uri, **fields):
    parsed = urlsplit(uri)
    query = '&'.join(filter(None, [parsed.query, urlencode({k: v for k, v in fields.items() if v})]))
    return HttpResponseRedirect(urlunsplit(parsed._replace(query=query)))


def _error(code, status=400):
    return JsonResponse({'error': code}, status=status)


def _issue_code(user, project, authorization, response_params):
    code = secrets.token_urlsafe(32)
    AgentMcpGrant.objects.create(owner=user, project_id=project, code_hash=hash_api_key(code),
                                 code_expires_at=timezone.now() + timedelta(minutes=5), **authorization)
    return _redirect(authorization['redirect_uri'], code=code, **response_params)


def _login(request):
    form = AuthenticationForm(request, data=request.POST if request.method == 'POST' else None)
    if request.method == 'POST':
        if not LoginRateThrottle().allow_request(Request(request), None):
            return _error('temporarily_unavailable', 429)
        if form.is_valid():
            login(request, form.get_user())
            return HttpResponseRedirect(reverse('agents-oauth-authorize', query=request.GET))
    return render(request, 'agents/mcp_oauth.html', {'login_form': form})


def _reuse_consent(user, project, authorization, response_params, bind_to_resource):
    with transaction.atomic():
        lock_consent_owner(user.pk)
        previous = AgentMcpGrant.objects.filter(owner=user, client_id=authorization['client_id'], project_id=project,
                                                client_metadata_digest=authorization['client_metadata_digest'],
                                                expires_at__gt=timezone.now(), portal_revoked_at__isnull=True)
        if bind_to_resource:
            previous = previous.filter(resource=authorization['resource'], redirect_uri=authorization['redirect_uri'])
        scopes = set(authorization['scopes'])
        if any(scopes.issubset(granted) for granted in previous.values_list('scopes', flat=True).distinct()):
            return _issue_code(user, project, authorization, response_params)
    return None


def _authorization_parameters(config, query):
    resource = query.get('resource', '')
    challenge = query.get('code_challenge', '')
    if resource_for(config, resource) is None:
        return 'invalid_target'
    if query.get('response_type') != 'code':
        return 'unsupported_response_type'
    if query.get('code_challenge_method') != 'S256' or not re.fullmatch(r'[A-Za-z0-9_-]{43}', challenge):
        return 'invalid_request'
    requested = set(query.get('scope', 'portal.read').split())
    if 'portal.read' not in requested or requested - SCOPE_MAP.keys():
        return 'invalid_scope'
    return {'resource': resource, 'scopes': sorted(SCOPE_MAP[scope] for scope in requested), 'challenge': challenge}


def _discover_client(request, client_id, redirect_uri):
    if not OAuthClientMetadataRateThrottle().allow_request(Request(request), None):
        return _error('temporarily_unavailable', 429)
    try:
        metadata = cimd.discover(client_id)
    except cimd.InvalidMetadata:
        return _error('invalid_client')
    except cimd.MetadataUnavailable:
        return _error('temporarily_unavailable', 503)
    if not metadata.accepts_redirect(redirect_uri):
        return _error('invalid_request')
    return metadata


def _consent(request, client, authorization, response_params, bind_to_resource):
    redirect_uri = authorization['redirect_uri']
    metadata_digest = authorization['client_metadata_digest']
    scopes = set(authorization['scopes'])
    project_hint = request.GET.get('project')
    projects = [project for project in client.policy.get('projects', {})
                if (project_hint is None or project == project_hint)
                and scopes.issubset(project_scopes(client.policy, project, request.user))]
    if (metadata_digest or project_hint is not None) and not projects:
        return _redirect(redirect_uri, error='access_denied', **response_params)
    if request.method == 'POST':
        project = request.POST.get('project', '')
        if request.POST.get('decision') != 'allow' or project not in projects:
            return _redirect(redirect_uri, error='access_denied', **response_params)
        if metadata_digest and request.POST.get('client_metadata_digest') != metadata_digest:
            return _error('invalid_request')
        return _issue_code(request.user, project, authorization, response_params)
    if len(projects) == 1 and request.GET.get('prompt') != 'consent':
        reused = _reuse_consent(request.user, projects[0], authorization, response_params, bind_to_resource)
        if reused is not None:
            return reused
    return render(request, 'agents/mcp_oauth.html', {
        'client_id': (urlsplit(redirect_uri).netloc if client.name and not metadata_digest
                      else authorization['client_id']),
        'client_name': client.name, 'client_metadata_digest': metadata_digest,
        'resource': authorization['resource'] if bind_to_resource else '',
        'projects': projects, 'can_write': 'write' in scopes, 'can_refresh': client.can_refresh,
    })


@require_GET
def authorization_metadata(_request):
    ''' Advertise authorization, client registration and resource introspection. '''
    config = _config()
    issuer = config['issuer']
    metadata = {
        'issuer': issuer,
        'authorization_endpoint': f'{issuer}/api/agents/oauth/authorize',
        'token_endpoint': f'{issuer}/api/agents/oauth/token',
        'introspection_endpoint': f'{issuer}/api/agents/oauth/introspect',
        'introspection_endpoint_auth_methods_supported': ['client_secret_basic'],
        'grant_types_supported': ['authorization_code'], 'response_types_supported': ['code'],
        'code_challenge_methods_supported': ['S256'], 'token_endpoint_auth_methods_supported': ['none'],
        'scopes_supported': list(SCOPE_MAP), 'authorization_response_iss_parameter_supported': True,
    }
    if dynamic_client_policy(config):
        metadata['registration_endpoint'] = f'{issuer}/api/agents/oauth/register'
        metadata['grant_types_supported'].append('refresh_token')
    if cimd_policy(config):
        metadata['client_id_metadata_document_supported'] = True
    return JsonResponse(metadata)


@never_cache
@csrf_exempt
@require_POST
def register(request):
    ''' Accept public client metadata locally under the configured registration policy. '''
    if not dynamic_client_policy(_config()):
        raise Http404()
    if request.content_type != 'application/json':
        return _error('invalid_client_metadata', 415)
    if not OAuthClientRegistrationRateThrottle().allow_request(Request(request), None):
        return _error('temporarily_unavailable', 429)
    try:
        body = request.read(oauth_registration.MAX_REGISTRATION_BYTES + 1)
        if len(body) > oauth_registration.MAX_REGISTRATION_BYTES:
            return _error('invalid_client_metadata', 413)
        registration = oauth_registration.register_client(json.loads(body))
    except oauth_registration.InvalidRegistration as error:
        return _error(str(error))
    except (OSError, ValueError, RecursionError):
        return _error('invalid_client_metadata')
    return JsonResponse(registration, status=201)


def _client_for_authorization(config, client_id, redirect_uri):
    if client_id in config['clients']:
        client = config['clients'][client_id]
        if (not client or len(client_id) > 128 or len(redirect_uri) > 512
                or redirect_uri not in client.get('redirect_uris', [])):
            return _error('invalid_request')
        return _OAuthClient(client)
    if client_id.startswith(DYNAMIC_CLIENT_PREFIX):
        client = dynamic_client_policy(config)
        registration = oauth_registration.read_registration(client_id) if client else None
        if registration is None:
            return _error('invalid_client')
        if not oauth_registration.valid_redirect(redirect_uri) or not registration.accepts_redirect(redirect_uri):
            return _error('invalid_request')
        return _OAuthClient(client, name=registration.name, can_refresh=registration.can_refresh)
    client = cimd_policy(config)
    if not client:
        return _error('invalid_request')
    try:
        cimd.client_identifier(client_id)
    except cimd.InvalidMetadata:
        return _error('invalid_client')
    return _OAuthClient(client, uses_cimd=True) if cimd.valid_redirect(redirect_uri) else _error('invalid_request')


@never_cache
@csrf_protect
@require_http_methods(['GET', 'POST'])
def authorize(request):
    ''' Authenticate a Portal account and ask it to approve the registered project and scope. '''
    config = _config()
    query = request.GET
    if any(len(query.getlist(key)) != 1 for key in query):
        return _error('invalid_request')
    client_id = query.get('client_id', '')
    redirect_uri = query.get('redirect_uri', '')
    state = query.get('state', '')
    if len(state) > 512 or len(redirect_uri) > cimd.MAX_CLIENT_URI or not safe_url(redirect_uri):
        return _error('invalid_request')
    client = _client_for_authorization(config, client_id, redirect_uri)
    if isinstance(client, HttpResponse):
        return client
    response_params = {'state': state, 'iss': config['issuer']}
    parameters = _authorization_parameters(config, query)
    if isinstance(parameters, str):
        return _error(parameters) if client.uses_cimd else _redirect(redirect_uri, error=parameters, **response_params)
    if not request.user.is_authenticated:
        return _login(request)

    metadata_digest = ''
    if client.uses_cimd:
        metadata = _discover_client(request, client_id, redirect_uri)
        if isinstance(metadata, HttpResponse):
            return metadata
        client = replace(client, name=metadata.name)
        metadata_digest = metadata.consent_digest(redirect_uri)
    authorization = {'client_id': client_id, 'redirect_uri': redirect_uri, 'client_metadata_digest': metadata_digest,
                     **parameters}
    return _consent(request, client, authorization, response_params,
                    'resources' in config or client_id.startswith(DYNAMIC_CLIENT_PREFIX))


def _exchange_code(config, data):
    verifier = data.get('code_verifier', '')
    code = data.get('code', '')
    client_id = data.get('client_id', '')
    redirect_uri = data.get('redirect_uri', '')
    if (not re.fullmatch(r'[A-Za-z0-9._~-]{43,128}', verifier) or not re.fullmatch(r'[A-Za-z0-9_-]{43}', code)
            or not client_id or len(client_id) > cimd.MAX_CLIENT_URI or '\0' in client_id
            or len(redirect_uri) > cimd.MAX_CLIENT_URI or '\0' in redirect_uri or not safe_url(redirect_uri)):
        return 'invalid_grant'
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    now = timezone.now()
    grant = AgentMcpGrant.objects.select_related('owner').filter(
        code_hash=hash_api_key(code), code_expires_at__gt=now, token_hash__isnull=True,
        client_id=client_id, redirect_uri=redirect_uri, portal_revoked_at__isnull=True,
    ).first()
    if (grant is None or not hmac.compare_digest(grant.challenge, challenge) or not grant_is_allowed(config, grant)
            or data.get('resource', grant.resource) != grant.resource):
        return 'invalid_grant'
    return claim_code(config, grant, now)


@never_cache
@csrf_exempt
@require_POST
def token(request):
    ''' Redeem a verified code or a rotating refresh credential at Portal. '''
    config = _config()
    data = request.POST
    if any(len(data.getlist(key)) != 1 for key in data):
        return _error('invalid_request')
    grant_type = data.get('grant_type')
    if grant_type == 'authorization_code':
        result = _exchange_code(config, data)
    elif grant_type == 'refresh_token' and dynamic_client_policy(config):
        result = exchange_refresh(config, data)
    else:
        return _error('unsupported_grant_type')
    if isinstance(result, str):
        return _error(result)
    maybe_prune_agent_logs()
    return JsonResponse(result)


@never_cache
@csrf_exempt
@require_POST
def introspect(request):
    ''' Return only tokens intended for the authenticated MCP resource. '''
    config = _config()
    resource = authenticate_resource(config, request.headers.get('Authorization', ''))
    if resource is None:
        return _error('invalid_client', 401)
    if len(request.POST.getlist('token')) > 1 or len(request.POST.getlist('resource')) > 1:
        return _error('invalid_request')
    bearer = request.POST.get('token', '')
    if not re.fullmatch(r'rcm_[A-Za-z0-9_-]{43}', bearer):
        return JsonResponse({'active': False})
    grant = AgentMcpGrant.objects.select_related('owner', 'refresh_token').filter(
        token_hash=hash_api_key(bearer), expires_at__gt=timezone.now(),
    ).first()
    if (grant is None or not resource.matches(grant.resource)
            or request.POST.get('resource', grant.resource) != grant.resource
            or not grant_is_allowed(config, grant) or (grant.portal_revoked_at and (
                not resource.portal_delegation or grant.client_id.startswith(DYNAMIC_CLIENT_PREFIX)))):
        return JsonResponse({'active': False})
    result = {
        'active': True, 'iss': config['issuer'], 'aud': grant.resource, 'sub': f'portal:{grant.owner_id}',
        'exp': int(grant.expires_at.timestamp()), 'token_type': 'Bearer', 'client_id': grant.client_id,
        'scope': public_scope(grant.scopes),
    }
    if resource.portal_delegation:
        result.update(project_id=grant.project_id, scopes=grant.scopes, portal_account_id=grant.owner_id,
                      portal_username=grant.owner.username, grant_id=str(grant.pk),
                      portal_token=portal_token(grant) if grant.portal_revoked_at is None else None)
        renewal = getattr(grant, 'refresh_token', None)
        if renewal is not None:
            result['delegation_generation'] = str(renewal.family)
    return JsonResponse(result)


@never_cache
@csrf_protect
@require_http_methods(['GET', 'POST'])
def manage(request):
    ''' Show and revoke access and renewal credentials for an MCP resource. '''
    config = _config()
    if not request.user.is_authenticated:
        return HttpResponse('Sign in to Portal to manage MCP access.', status=403)
    scoped = 'resources' in config or dynamic_client_policy(config) is not None
    if request.method == 'POST':
        project = request.POST.get('project', '')
        resource = request.POST.get('resource', '')
        if not re.fullmatch(PROJECT_PATTERN, project) or (scoped and (not resource or len(resource) > 256)):
            return _error('invalid_request')
        # Also invalidate any outstanding code for this project that has not been exchanged yet.
        with transaction.atomic():
            lock_consent_owner(request.user.pk)
            pending = AgentMcpGrant.objects.filter(
                owner=request.user, project_id=project, portal_revoked_at__isnull=True,
            )
            if scoped:
                pending = pending.filter(resource=resource)
            pending.update(
                portal_revoked_at=timezone.now(),
            )
        return HttpResponseRedirect(reverse('agents-oauth-grants'))
    now = timezone.now()
    grants = AgentMcpGrant.objects.filter(owner=request.user, portal_revoked_at__isnull=True).filter(
        Q(expires_at__gt=now) | Q(refresh_token__expires_at__gt=now, refresh_token__used_at__isnull=True),
    )
    fields = ('project_id', 'resource') if scoped else ('project_id',)
    projects = grants.order_by(*fields).values(*fields).distinct()
    return render(request, 'agents/mcp_oauth.html', {'manage_projects': projects, 'management': True})
