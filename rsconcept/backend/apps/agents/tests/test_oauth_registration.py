''' Vendor-independent OAuth registration and resource isolation through Portal. '''
import base64
import hashlib
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from django.test import Client, TestCase, override_settings
from django.utils import timezone, translation

from apps.agents.models import AgentMcpGrant, AgentMcpRefreshToken, hash_api_key
from apps.agents.services.retention import prune_agent_logs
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
RESOURCES: dict[str, dict[str, object]] = {'first': {'url': RESOURCE}, 'second': {'url': OTHER_RESOURCE}}
CONFIG = {
    'issuer': ISSUER, 'clients': {}, 'dynamic_registration': POLICY, 'cimd': POLICY,
    'resources': RESOURCES,
}
WRITE_CONFIG = {
    **CONFIG,
    'dynamic_registration': {'projects': {'shared': {'users': '*', 'scopes': ['read', 'write']}}},
    'resources': {**RESOURCES, 'first': {'url': RESOURCE, 'portal_delegation': True}},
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

    def register_client(self, grant_types=None, name='Local Agent'):
        ''' Register a native public client in the Portal. '''
        response = self.client.post(REGISTRATION, {
            'client_name': name, 'redirect_uris': [REDIRECT], 'token_endpoint_auth_method': 'none',
            'grant_types': grant_types or ['authorization_code', 'refresh_token'], 'response_types': ['code'],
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

    def issue_tokens(self, client_id, resource):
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
        return issued.json()

    def refresh(self, client_id, credential, **parameters):
        ''' Send an OAuth refresh request to the Portal token endpoint. '''
        return self.client.post(TOKEN, {'grant_type': 'refresh_token', 'client_id': client_id,
                                        'refresh_token': credential, **parameters})

    def test_two_resources_register_authorize_validate_and_revoke_locally(self):
        with patch('apps.agents.services.cimd.discover') as discover:
            metadata = self.client.get('/.well-known/oauth-authorization-server').json()
            self.assertEqual(metadata['registration_endpoint'], ISSUER + REGISTRATION)
            self.assertEqual(metadata['introspection_endpoint'], ISSUER + INTROSPECT)
            self.assertEqual(metadata['grant_types_supported'], ['authorization_code', 'refresh_token'])
            self.assertNotIn('client_id_metadata_document_supported', metadata)
            registration = self.register_client()
            self.assertEqual(registration['grant_types'], ['authorization_code', 'refresh_token'])
            self.assertEqual(self.register_client()['client_id'], registration['client_id'])
            self.assertNotIn('client_secret', registration)
            client_id = registration['client_id']
            token = self.issue_tokens(client_id, RESOURCE)['access_token']
            other_token = self.issue_tokens(client_id, OTHER_RESOURCE)['access_token']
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

    def test_legacy_dcr_registration_continues_without_refresh(self):
        auth_only = self.register_client(['authorization_code'])
        self.assertEqual(auth_only['grant_types'], ['authorization_code'])
        self.assertNotEqual(auth_only['client_id'], self.register_client()['client_id'])
        tokens = self.issue_tokens(auth_only['client_id'], RESOURCE)
        self.assertEqual(tokens['expires_in'], 24 * 60 * 60)
        self.assertNotIn('refresh_token', tokens)

    @override_settings(AGENT_MCP_OAUTH=WRITE_CONFIG)
    def test_refresh_does_not_enlarge_scope_or_cross_client_or_resource(self):
        client_id = self.register_client()['client_id']
        other_client = self.register_client(name='Other Agent')['client_id']
        initial = self.issue_tokens(client_id, RESOURCE)
        self.assertEqual((initial['scope'], initial['expires_in']), ('portal.read', 24 * 60 * 60))
        original = initial['refresh_token']
        entry = AgentMcpRefreshToken.objects.get(token_hash=hash_api_key(original))
        self.assertGreater(entry.expires_at - timezone.now(), timedelta(days=29))
        self.assertEqual(self.refresh(other_client, original).json(), {'error': 'invalid_grant'})
        self.assertEqual(self.refresh(client_id, original, resource=OTHER_RESOURCE).json(), {'error': 'invalid_grant'})
        self.assertEqual(self.refresh(client_id, original, scope='portal.read portal.write').json(), {'error': 'invalid_scope'})

        AgentMcpGrant.objects.filter(pk=entry.grant_id).update(expires_at=timezone.now() - timedelta(seconds=1))
        rotated = self.refresh(client_id, original, resource=RESOURCE).json()
        self.assertEqual((rotated['scope'], rotated['expires_in']), ('portal.read', 24 * 60 * 60))
        self.assertNotEqual(rotated['refresh_token'], original)
        replacement = AgentMcpRefreshToken.objects.get(token_hash=hash_api_key(rotated['refresh_token']))
        self.assertEqual((replacement.family, replacement.expires_at), (entry.family, entry.expires_at))
        self.assertNotEqual(replacement.grant_id, entry.grant_id)

        self.assertEqual(self.refresh(client_id, original).json(), {'error': 'invalid_grant'})
        self.assertEqual(self.refresh(client_id, rotated['refresh_token']).json(), {'error': 'invalid_grant'})
        active = self.client.post(INTROSPECT, {'token': rotated['access_token']}, **resource_auth('first')).json()
        self.assertEqual(active, {'active': False})

    @override_settings(AGENT_MCP_OAUTH=WRITE_CONFIG)
    def test_write_token_lifetime_consent_and_live_policy(self):
        self.query['scope'] = 'portal.read portal.write'
        client_id = self.register_client()['client_id']
        with translation.override('ru'):
            consent = self.browser.get(AUTHORIZE, {**self.query, 'client_id': client_id, 'resource': RESOURCE})
            self.assertContains(consent, 'Чтение и запись')
            self.assertContains(consent, 'Токен доступа действует до 1 часа.')
            self.assertContains(consent, 'продлевать доступ в течение 30 дней')
        issued = self.issue_tokens(client_id, RESOURCE)
        self.assertEqual((issued['scope'], issued['expires_in']), ('portal.read portal.write', 3600))
        renewed = self.refresh(client_id, issued['refresh_token']).json()
        self.assertEqual((renewed['scope'], renewed['expires_in']), ('portal.read portal.write', 3600))
        previous = self.client.post(INTROSPECT, {'token': issued['access_token']}, **resource_auth('first')).json()
        current = self.client.post(INTROSPECT, {'token': renewed['access_token']}, **resource_auth('first')).json()
        self.assertEqual(previous['delegation_generation'], current['delegation_generation'])
        self.assertNotEqual(previous['grant_id'], current['grant_id'])
        self.assertNotEqual(previous['portal_token'], current['portal_token'])
        with override_settings(AGENT_MCP_OAUTH=CONFIG):
            self.assertEqual(self.refresh(client_id, renewed['refresh_token']).json(), {'error': 'invalid_grant'})
            self.assertEqual(self.client.post(INTROSPECT, {'token': renewed['access_token']},
                                              **resource_auth('first')).json(), {'active': False})
        self.user.is_active = False
        self.user.save(update_fields=['is_active'])
        self.assertEqual(self.refresh(client_id, renewed['refresh_token']).json(), {'error': 'invalid_grant'})

    @override_settings(AGENT_MCP_OAUTH=WRITE_CONFIG)
    def test_replay_revokes_narrowed_family_even_when_write_is_no_longer_allowed(self):
        self.query['scope'] = 'portal.read portal.write'
        client_id = self.register_client()['client_id']
        initial = self.issue_tokens(client_id, RESOURCE)
        narrowed = self.refresh(client_id, initial['refresh_token'], scope='portal.read').json()
        self.assertEqual((narrowed['scope'], narrowed['expires_in']), ('portal.read', 86400))
        read_access = {'token': narrowed['access_token']}
        with override_settings(AGENT_MCP_OAUTH=CONFIG):
            self.assertTrue(self.client.post(INTROSPECT, read_access, **resource_auth('first')).json()['active'])
            self.assertEqual(self.refresh(client_id, initial['refresh_token']).json(), {'error': 'invalid_grant'})
            self.assertFalse(self.client.post(INTROSPECT, read_access, **resource_auth('first')).json()['active'])

    def test_revoke_expired_access_with_live_refresh_leaves_other_resource(self):
        client_id = self.register_client()['client_id']
        first = self.issue_tokens(client_id, RESOURCE)
        other = self.issue_tokens(client_id, OTHER_RESOURCE)
        expired = timezone.now() - timedelta(seconds=1)
        AgentMcpGrant.objects.filter(token_hash=hash_api_key(first['access_token'])).update(expires_at=expired)
        self.assertContains(self.browser.get(MANAGE), RESOURCE)
        revoked = self.browser.post(MANAGE, {'project': 'shared', 'resource': RESOURCE})
        self.assertEqual(revoked.status_code, 302)
        self.assertNotContains(self.browser.get(MANAGE), RESOURCE)
        self.assertEqual(self.refresh(client_id, first['refresh_token']).json(), {'error': 'invalid_grant'})
        self.assertEqual(self.refresh(client_id, other['refresh_token']).status_code, 200)

    def test_refresh_expires_at_its_original_deadline(self):
        client_id = self.register_client()['client_id']
        first = self.issue_tokens(client_id, RESOURCE)
        entry = AgentMcpRefreshToken.objects.filter(token_hash=hash_api_key(first['refresh_token']))
        with patch('apps.agents.services.oauth_tokens.timezone.now', return_value=entry.get().expires_at):
            self.assertEqual(self.refresh(client_id, first['refresh_token']).json(), {'error': 'invalid_grant'})
        self.assertIsNone(entry.get().used_at)

    def test_cleanup_preserves_replay_records_until_the_family_deadline(self):
        first = self.issue_tokens(self.register_client()['client_id'], RESOURCE)
        entry = AgentMcpRefreshToken.objects.get(token_hash=hash_api_key(first['refresh_token']))
        self.assertEqual(self.refresh(entry.grant.client_id, first['refresh_token']).status_code, 200)
        family = AgentMcpRefreshToken.objects.filter(family=entry.family)
        AgentMcpGrant.objects.filter(refresh_token__family=entry.family).update(expires_at=timezone.now())
        prune_agent_logs(force=True)
        self.assertEqual(family.count(), 2)
        family.update(expires_at=timezone.now())
        prune_agent_logs(force=True)
        self.assertFalse(family.exists())

    def test_cleanup_removes_expired_access_tokens_from_clients_without_refresh(self):
        client_id = self.register_client(['authorization_code'])['client_id']
        expired = self.issue_tokens(client_id, RESOURCE)
        active = self.issue_tokens(client_id, OTHER_RESOURCE)
        expired_grant = AgentMcpGrant.objects.filter(token_hash=hash_api_key(expired['access_token']))
        expired_grant.update(expires_at=timezone.now())

        prune_agent_logs(force=True)

        self.assertFalse(expired_grant.exists())
        self.assertTrue(AgentMcpGrant.objects.filter(token_hash=hash_api_key(active['access_token'])).exists())
