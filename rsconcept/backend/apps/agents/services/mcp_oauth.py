''' Trusted deployment configuration and audience-bound Portal credentials. '''
import base64
import binascii
import hashlib
import hmac
import re
from dataclasses import dataclass, field
from urllib.parse import unquote_plus, urlsplit

from django.conf import settings
from django.utils import timezone

from ..models import AgentMcpGrant

PROJECT_PATTERN = r'[A-Za-z0-9][A-Za-z0-9._-]{0,63}'
DYNAMIC_CLIENT_PREFIX = 'portal-dcr_'


@dataclass(frozen=True)
class McpResource:
    ''' Operator-approved token audience and its independent introspection credential. '''

    identifier: str
    url: str
    secret: str = field(repr=False)
    workspaces: bool = False
    portal_delegation: bool = False

    def matches(self, audience: str) -> bool:
        ''' Match an exact endpoint or an explicitly enabled named workspace. '''
        return audience == self.url or (self.workspaces and audience.startswith(self.url + '/')
                                        and bool(re.fullmatch(PROJECT_PATTERN, audience[len(self.url) + 1:])))


def safe_url(value):
    ''' Permit TLS endpoints and explicit loopback URLs for local clients. '''
    if not isinstance(value, str) or re.search(r'[\s\\]', value):
        return False
    try:
        url = urlsplit(value)
        if url.port is not None and url.port == 0:
            return False
    except ValueError:
        return False
    return bool(url.hostname and not (url.username or url.password or url.fragment) and (
        url.scheme == 'https' or (url.scheme == 'http' and url.hostname in ('127.0.0.1', 'localhost', '::1'))
    ))


def configuration():
    ''' OAuth routes exist only when the issuer and trusted resources are configured. '''
    config = settings.AGENT_MCP_OAUTH
    if not isinstance(config, dict):
        return None
    issuer = config.get('issuer')
    if (not safe_url(issuer) or urlsplit(issuer).path or urlsplit(issuer).query
            or not isinstance(config.get('clients'), dict) or not registered_resources(config)):
        return None
    return config


def _configured_resource(identifier, item, secrets):
    if not re.fullmatch(PROJECT_PATTERN, identifier) or not isinstance(item, dict):
        return None
    url = item.get('url')
    secret = secrets.get(identifier)
    workspaces = item.get('workspaces', False)
    delegation = item.get('portal_delegation', False)
    if (not safe_url(url) or len(url) > 256 or '#' in url or '?' in url
            or not isinstance(workspaces, bool) or (workspaces and url.endswith('/'))
            or not isinstance(delegation, bool) or not isinstance(secret, str)
            or not re.fullmatch(r'\S{32,512}', secret)):
        return None
    return McpResource(identifier, url, secret, workspaces, delegation)


def registered_resources(config):
    ''' Resolve explicit resources or retain the single-host RSTool configuration. '''
    if 'resources' not in config:
        origin = config.get('mcp_origin')
        secret = settings.AGENT_MCP_OAUTH_SERVICE_SECRET
        if safe_url(origin) and not urlsplit(origin).path and not urlsplit(origin).query and len(secret) >= 32:
            return [McpResource('rstool', origin + '/mcp', secret, workspaces=True, portal_delegation=True)]
        return []
    resources, secrets = config['resources'], settings.AGENT_MCP_OAUTH_RESOURCE_SECRETS
    if 'mcp_origin' in config or not isinstance(resources, dict) or not isinstance(secrets, dict):
        return []
    entries = []
    for identifier, item in resources.items():
        resource = _configured_resource(identifier, item, secrets)
        if resource is None or any(other.secret == resource.secret or other.matches(resource.url)
                                   or resource.matches(other.url) for other in entries):
            return []
        entries.append(resource)
    return entries


def resource_for(config, audience):
    ''' Resolve a currently registered, unambiguous audience. '''
    if len(audience) > 256:
        return None
    return next((entry for entry in registered_resources(config) if entry.matches(audience)), None)


def authenticate_resource(config, header):
    ''' Use resource-specific Basic authentication or the RSTool bearer credential. '''
    scheme, _, credentials = header.partition(' ')
    if not credentials or len(credentials) > 4096:
        return None
    resources = registered_resources(config)
    if scheme.lower() == 'bearer':
        return next((entry for entry in resources
                     if hmac.compare_digest(entry.secret.encode(), credentials.encode())), None)
    if scheme.lower() != 'basic':
        return None
    try:
        identifier, separator, secret = base64.b64decode(credentials, validate=True).decode('utf-8').partition(':')
    except (binascii.Error, UnicodeError, ValueError):
        return None
    if not separator:
        return None
    entry = next((item for item in resources if item.identifier == unquote_plus(identifier)), None)
    return entry if entry and hmac.compare_digest(entry.secret.encode(), unquote_plus(secret).encode()) else None


def cimd_policy(config):
    ''' Enable discovery only when the operator supplies an explicit project policy. '''
    if 'dynamic_registration' in config:
        return None
    policy = config.get('cimd')
    if isinstance(policy, dict) and isinstance(policy.get('projects'), dict) and policy['projects']:
        return policy
    return None


def dynamic_client_policy(config):
    ''' Use operator-defined permissions for clients registered on this Portal. '''
    policy = config.get('dynamic_registration')
    if isinstance(policy, dict) and isinstance(policy.get('projects'), dict) and policy['projects']:
        return policy
    return None


def project_scopes(client, project_id, user):
    ''' Resolve membership and maximum scopes from server-side registration. '''
    if not client or not user.is_active or not re.fullmatch(PROJECT_PATTERN, project_id):
        return set()
    project = client.get('projects', {}).get(project_id, {})
    users = project.get('users', [])
    if users != '*' and (not isinstance(users, list) or user.pk not in users):
        return set()
    return {'read', 'write'}.intersection(project.get('scopes', ['read']))


def grant_is_allowed(config, grant):
    ''' Revalidate current registration on both MCP and Portal requests. '''
    client = config['clients'].get(grant.client_id)
    if grant.client_metadata_digest:
        client = cimd_policy(config) if grant.client_id not in config['clients'] else None
    elif client is None and grant.client_id.startswith(DYNAMIC_CLIENT_PREFIX):
        client = dynamic_client_policy(config)
    allowed = project_scopes(client, grant.project_id, grant.owner)
    return bool(allowed) and set(grant.scopes).issubset(allowed) and resource_for(config, grant.resource) is not None


def portal_token(grant):
    ''' Mint a distinct deterministic bearer restricted to this Portal deployment. '''
    data = f'portal-agent-delegation-v1:{grant.pk.hex}'.encode()
    signature = hmac.new(settings.SECRET_KEY.encode(), data, hashlib.sha256).hexdigest()
    return f'rcd_{grant.pk.hex}_{signature}'


def authenticate_delegation(token):
    ''' Validate a short-lived Portal-only credential and its live authorization. '''
    match = re.fullmatch(r'rcd_([a-f0-9]{32})_[a-f0-9]{64}', token)
    config = configuration()
    if match is None or config is None:
        return None
    grant = AgentMcpGrant.objects.select_related('owner').filter(
        pk=match[1], portal_revoked_at__isnull=True, expires_at__gt=timezone.now(),
    ).first()
    if grant is None or not hmac.compare_digest(portal_token(grant), token) or not grant_is_allowed(config, grant):
        return None
    resource = resource_for(config, grant.resource)
    return grant if resource and resource.portal_delegation else None
