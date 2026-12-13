''' Authentication: Bearer API keys for /api/agents data routes. '''
from __future__ import annotations

from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework import authentication, exceptions
from rest_framework.request import Request

from .models import ApiKey
from .permissions import AgentDataAccess
from .services.mcp_oauth import authenticate_delegation


class ApiKeyAuthentication(authentication.BaseAuthentication):
    ''' Authenticate via ``Authorization: Bearer rcp_…``. '''
    keyword = 'Bearer'

    def authenticate(self, request: Request):
        try:
            auth_header = authentication.get_authorization_header(request).decode('utf-8')
        except UnicodeError as error:
            raise exceptions.AuthenticationFailed('Invalid Authorization header.') from error
        if not auth_header:
            return None

        parts = auth_header.split()
        if not parts or parts[0] != self.keyword:
            return None
        if len(parts) != 2:
            raise exceptions.AuthenticationFailed('Invalid Authorization header for API key.')

        token = parts[1]
        key = authenticate_delegation(token) if token.startswith('rcd_') else ApiKey.authenticate_token(token)
        if key is None:
            raise exceptions.AuthenticationFailed('Invalid or revoked API key.')

        return (key.owner, key)

    def authenticate_header(self, request: Request) -> str:
        ''' So a failed key is 401, not 403. 403 stays for a valid key without permission. '''
        return self.keyword


class AgentBearerScheme(OpenApiAuthenticationExtension):
    ''' Document agent tokens only on endpoints using ApiKeyAuthentication. '''
    target_class = ApiKeyAuthentication
    name = 'agentBearerAuth'

    def get_security_definition(self, auto_schema):
        return {'type': 'http', 'scheme': 'bearer'}

    def get_security_requirement(self, auto_schema):
        requirement = super().get_security_requirement(auto_schema)
        if AgentDataAccess.allows_anonymous(auto_schema.method, auto_schema.view):
            return [requirement, {}]
        return requirement
