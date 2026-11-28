''' Vendor-independent OAuth registration and resource isolation through Portal. '''
import base64
import hashlib
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from django.test import Client, TestCase, override_settings

from apps.users.models import User

ISSUER = 'https://portal.example.ru'
RESOURCE = 'https://mcp-one.example/tools'
OTHER_RESOURCE = 'https://mcp-two.example/stream'
REDIRECT = 'http://127.0.0.1:39231/callback'
REGISTRATION = '/api/agents/oauth/register'
AUTHORIZE = '/api/agents/oauth/authorize'
TOKEN = '/api/agents/oauth/token'
INTROSPECT = '/api/agents/oauth/introspect'
MANAGE = '/api/agents/oauth/grants'
SECRETS = {'first': 'fixture-1' * 5, 'second': 'fixture-2' * 5}
POLICY = {'projects': {'shared': {'users': '*', 'scopes': ['read']}}}
CONFIG = {
    'issuer': ISSUER, 'clients': {}, 'dynamic_registration': POLICY, 'cimd': POLICY,
    'resources': {'first': {'url': RESOURCE}, 'second': {'url': OTHER_RESOURCE}},
}


def resource_auth(name):
    ''' Construct an introspection header for the fixture MCP resource. '''
    return {'HTTP_AUTHORIZATION': 'Basic ' + base64.b64encode(f'{name}:{SECRETS[name]}'.encode()).decode()}


@override_settings(AGENT_MCP_OAUTH=CONFIG, AGENT_MCP_OAUTH_RESOURCE_SECRETS=SECRETS)
class TestPortalOAuthRegistration(TestCase):
    ''' A generic public client and two independent MCP servers share the Portal issuer. '''

    def setUp(self):
        self.browser = Client()
        self.user = User.objects.create_user(username='OAuth account')
        self.browser.force_login(self.user)
        self.verifier = 'v' * 43
        challenge = base64.urlsafe_b64encode(hashlib.sha256(self.verifier.encode()).digest()).rstrip(b'=').decode()
        self.query = {'redirect_uri': REDIRECT, 'response_type': 'code', 'scope': 'portal.read',
                      'code_challenge': challenge, 'code_challenge_method': 'S256', 'state': 'client-state'}

    def register_client(self):
        ''' Register a native public client in the Portal. '''
        response = self.client.post(REGISTRATION, {
            'client_name': 'Local Agent', 'redirect_uris': [REDIRECT], 'token_endpoint_auth_method': 'none',
            'grant_types': ['authorization_code', 'refresh_token'], 'response_types': ['code'],
            'client_uri': 'https://publisher.example/client',
        }, content_type='application/json')
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def open_authorization(self, client_id, resource):
        ''' Open the actual Portal consent view for a registered audience. '''
        payload = {**self.query, 'client_id': client_id, 'resource': resource}
        response = self.browser.get(AUTHORIZE, payload)
        self.assertContains(response, resource)
        self.assertContains(response, 'Local Agent')
        return response.wsgi_request.get_full_path()

    def issue_token(self, client_id, resource):
        ''' Approve an MCP resource and redeem the authorization code. '''
        consent_url = self.open_authorization(client_id, resource)
        approved = self.browser.post(consent_url, {'decision': 'allow', 'project': 'shared'})
        result = parse_qs(urlsplit(approved.url).query)
        self.assertEqual((result['iss'], result['state']), ([ISSUER], ['client-state']))
        payload = {'grant_type': 'authorization_code', 'code': result['code'][0], 'client_id': client_id,
                   'redirect_uri': REDIRECT, 'resource': resource, 'code_verifier': self.verifier}
        denied = self.client.post(TOKEN, {**payload, 'resource': 'https://wrong.example/tools'})
        self.assertEqual(denied.json(), {'error': 'invalid_grant'})
        issued = self.client.post(TOKEN, payload)
        self.assertEqual(issued.status_code, 200, issued.content)
        return issued.json()['access_token']

    def test_two_resources_register_authorize_validate_and_revoke_locally(self):
        with patch('apps.agents.services.cimd.discover') as discover:
            metadata = self.client.get('/.well-known/oauth-authorization-server').json()
            self.assertEqual(metadata['registration_endpoint'], ISSUER + REGISTRATION)
            self.assertEqual(metadata['introspection_endpoint'], ISSUER + INTROSPECT)
            self.assertNotIn('client_id_metadata_document_supported', metadata)
            registration = self.register_client()
            self.assertEqual(registration['grant_types'], ['authorization_code'])
            self.assertEqual(self.register_client()['client_id'], registration['client_id'])
            self.assertNotIn('client_secret', registration)
            client_id = registration['client_id']
            token = self.issue_token(client_id, RESOURCE)
            other_token = self.issue_token(client_id, OTHER_RESOURCE)
            discover.assert_not_called()

        active = self.client.post(INTROSPECT, {'token': token}, **resource_auth('first')).json()
        self.assertTrue(active['active'])
        self.assertEqual((active['aud'], active['scope'], active['sub']), (RESOURCE, 'portal.read', f'portal:{self.user.pk}'))
        self.assertNotIn('portal_token', active)
        self.assertEqual(self.client.post(INTROSPECT, {'token': token}, **resource_auth('second')).json(), {'active': False})
        self.assertEqual(self.client.post(INTROSPECT, {'token': token}, HTTP_AUTHORIZATION='Basic invalid').status_code, 401)
        self.assertContains(self.browser.get(MANAGE), OTHER_RESOURCE)
        revoked = self.browser.post(MANAGE, {'project': 'shared', 'resource': RESOURCE})
        self.assertEqual(revoked.status_code, 302)
        self.assertEqual(self.client.post(INTROSPECT, {'token': token}, **resource_auth('first')).json(), {'active': False})
        self.assertTrue(self.client.post(INTROSPECT, {'token': other_token}, **resource_auth('second')).json()['active'])

    def test_dynamic_registration_validates_redirect_client_and_resource(self):
        bad = self.client.post(REGISTRATION, {'redirect_uris': ['http://client.example/callback']},
                               content_type='application/json')
        self.assertEqual(bad.json(), {'error': 'invalid_redirect_uri'})
        bad = self.client.post(REGISTRATION, {'redirect_uris': [REDIRECT], 'token_endpoint_auth_method': 'client_secret_basic'},
                               content_type='application/json')
        self.assertEqual(bad.json(), {'error': 'invalid_client_metadata'})
        registered = self.register_client()
        query = {**self.query, 'resource': RESOURCE, 'client_id': registered['client_id']}
        forged = self.browser.get(AUTHORIZE, {**query, 'client_id': registered['client_id'] + 'x'})
        self.assertEqual(forged.json(), {'error': 'invalid_client'})
        wrong_callback = self.browser.get(AUTHORIZE, {**query, 'redirect_uri': REDIRECT + '/different'})
        self.assertEqual(wrong_callback.status_code, 400)
        self.assertNotIn('Location', wrong_callback.headers)
        native = self.browser.get(AUTHORIZE, {**query, 'redirect_uri': 'http://127.0.0.1:39232/callback'})
        self.assertContains(native, 'Local Agent')
        unknown = self.browser.get(AUTHORIZE, {**query, 'resource': RESOURCE + '/unregistered'})
        self.assertEqual(parse_qs(urlsplit(unknown.url).query)['error'], ['invalid_target'])
