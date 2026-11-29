''' Public OAuth registration for clients that send their metadata to Portal. '''
import re
from dataclasses import dataclass
from urllib.parse import urlsplit

from django.core.signing import BadSignature, Signer

from .mcp_oauth import DYNAMIC_CLIENT_PREFIX, safe_url

MAX_REGISTRATION_BYTES = 8192
MAX_CLIENT_ID = 2048
_LOOPBACK = re.compile(r'(http://(?:127\.0\.0\.1|localhost|\[::1\]))(?::[0-9]+)?([/?].*)?')


class InvalidRegistration(ValueError):
    ''' The requested client metadata cannot be used for a public client. '''


def _redirect_key(uri: str) -> str:
    match = _LOOPBACK.fullmatch(uri)
    return match[1] + (match[2] or '') if match else uri


@dataclass(frozen=True)
class RegisteredClient:
    ''' Immutable registration signed by Portal with an OAuth-specific salt. '''

    name: str
    redirects: list[str]
    can_refresh: bool = False

    def accepts_redirect(self, uri: str) -> bool:
        ''' Match web redirects exactly and only ignore native loopback port changes. '''
        return any(_redirect_key(uri) == _redirect_key(registered) for registered in self.redirects)

    def issue(self):
        ''' Return the supported fields for a public authorization-code client. '''
        metadata = [self.name, self.redirects, True] if self.can_refresh else [self.name, self.redirects]
        signed = _signer().sign_object(metadata)
        client_id = DYNAMIC_CLIENT_PREFIX + signed
        if len(client_id) > MAX_CLIENT_ID:
            raise InvalidRegistration('invalid_client_metadata')
        grant_types = ['authorization_code', 'refresh_token'] if self.can_refresh else ['authorization_code']
        return {'client_id': client_id, 'client_name': self.name, 'redirect_uris': self.redirects,
                'grant_types': grant_types, 'response_types': ['code'], 'token_endpoint_auth_method': 'none'}


def _signer():
    return Signer(salt='portal.agents.oauth.client-registration.v1')


def valid_redirect(uri):
    ''' Permit HTTPS or loopback callbacks with bounded printable URI values. '''
    return (isinstance(uri, str) and len(uri) <= 512 and bool(re.fullmatch(r'[!-~]+', uri)) and '#' not in uri
            and safe_url(uri))


def _supports(metadata, key, value):
    values = metadata.get(key, [value])
    return isinstance(values, list) and all(isinstance(item, str) for item in values) and value in values


def register_client(metadata):
    ''' Validate callback and grant declarations without contacting any client URL. '''
    if not isinstance(metadata, dict):
        raise InvalidRegistration('invalid_client_metadata')
    redirects = metadata.get('redirect_uris')
    if not isinstance(redirects, list) or not redirects or not all(valid_redirect(uri) for uri in redirects):
        raise InvalidRegistration('invalid_redirect_uri')
    name = metadata.get('client_name', urlsplit(redirects[0]).hostname)
    if (metadata.get('token_endpoint_auth_method', 'none') != 'none'
            or not _supports(metadata, 'grant_types', 'authorization_code')
            or not _supports(metadata, 'response_types', 'code') or not isinstance(name, str)
            or not name.strip() or len(name) > 128 or not name.isprintable()):
        raise InvalidRegistration('invalid_client_metadata')
    can_refresh = 'refresh_token' in metadata.get('grant_types', [])
    return RegisteredClient(name.strip(), sorted(set(redirects)), can_refresh).issue()


def read_registration(client_id: str) -> RegisteredClient | None:
    ''' Verify a server-issued identifier without storing public registrations in the database. '''
    if not client_id.startswith(DYNAMIC_CLIENT_PREFIX) or len(client_id) > MAX_CLIENT_ID:
        return None
    try:
        name, redirects, *features = _signer().unsign_object(client_id[len(DYNAMIC_CLIENT_PREFIX):])
    except (BadSignature, ValueError):
        return None
    return RegisteredClient(name, redirects, features == [True])
