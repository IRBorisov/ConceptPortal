''' Quotas: shared budget, audit bounds, last-used write throttle. '''
from unittest.mock import patch

from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework import status

from apps.agents.models import AgentActionLog, AgentRateState, ApiKey
from apps.library.models import AccessPolicy
from apps.rsform.models import Constituenta, CstType, RSForm
from shared.EndpointTester import EndpointTester


class TestAgentQuota(EndpointTester):
    ''' API keys must not be able to flood schema tables or the action log. '''

    def setUp(self):
        super().setUp()
        cache.clear()
        self.owned = RSForm.create(title='Owned', alias='OWN', owner=self.user)
        self.owned_id = self.owned.model.pk
        _key, self.secret = ApiKey.create_for_user(self.user, 'Quota')
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.secret}')

    def _create_cst(self, alias: str):
        return self.client.post(
            f'/api/agents/rsforms/{self.owned_id}/constituents',
            {'alias': alias, 'cst_type': CstType.BASE, 'term_raw': alias},
            format='json',
        )

    def test_only_staff_can_issue_unlimited_keys(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/agents/keys', {'label': 'Denied', 'unlimited_requests': True}, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(ApiKey.objects.filter(unlimited_requests=True).exists())

    def test_staff_key_bypasses_shared_blocks_and_can_edit_private_schema(self):
        self.user.is_staff = True
        self.user.save(update_fields=['is_staff'])
        self.client.force_authenticate(user=self.user)
        issued = self.client.post('/api/agents/keys', {'label': 'Staff', 'unlimited_requests': True}, format='json')
        self.assertEqual(issued.status_code, status.HTTP_201_CREATED)
        self.assertTrue(issued.data['unlimited_requests'])
        self.assertTrue(self.client.get('/api/agents/keys').data[0]['unlimited_requests'])
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.secret}')
        with patch('apps.agents.services.quota.WRITE_PER_MINUTE', 1):
            self.assertEqual(self._create_cst('X1').status_code, status.HTTP_201_CREATED)
            self.assertEqual(self._create_cst('X2').status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {issued.data['secret']}")
        other = RSForm.create(title='Private', alias='P', owner=self.user2, access_policy=AccessPolicy.PRIVATE)
        url = f'/api/agents/rsforms/{other.model.pk}'
        with patch('apps.agents.throttling.consume', side_effect=AssertionError):
            self.assertEqual(self.client.get(f'{url}/details').status_code, status.HTTP_200_OK)
            result = self.client.post(f'{url}/constituents', {'alias': 'X1', 'cst_type': CstType.BASE}, format='json')
            self.assertEqual(result.status_code, status.HTTP_201_CREATED)
            created = self.client.post('/api/agents/rsforms', {'title': 'New', 'alias': 'N'}, format='json')
            self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        key = ApiKey.objects.get(pk=issued.data['id'])
        self.assertIsNotNone(key.last_used_at)
        self.assertTrue(AgentActionLog.objects.filter(api_key=key, action='rsform.create_cst').exists())

        self.user.is_staff = False
        self.user.save(update_fields=['is_staff'])
        self.assertEqual(self._create_cst('X3').status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(self.client.get(f'{url}/details').status_code, status.HTTP_403_FORBIDDEN)

    def test_write_quota_stops_further_mutations_without_extra_log_rows(self):
        with (
            patch('apps.agents.services.quota.WRITE_PER_MINUTE', 2),
            patch('apps.agents.services.quota.WRITE_PER_HOUR', 100),
        ):
            self.assertEqual(self._create_cst('X1').status_code, status.HTTP_201_CREATED)
            self.assertEqual(self._create_cst('X2').status_code, status.HTTP_201_CREATED)
            denied = self._create_cst('X3')

        self.assertEqual(denied.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(AgentActionLog.objects.filter(action='rsform.create_cst').count(), 2)
        self.assertFalse(Constituenta.objects.filter(schema_id=self.owned_id, alias='X3').exists())

    def test_keys_of_one_user_share_the_write_budget(self):
        _key2, secret2 = ApiKey.create_for_user(self.user, 'Second')
        with patch('apps.agents.services.quota.WRITE_PER_MINUTE', 1):
            self.assertEqual(self._create_cst('X1').status_code, status.HTTP_201_CREATED)
            self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {secret2}')
            denied = self._create_cst('X2')

        self.assertEqual(denied.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertFalse(Constituenta.objects.filter(schema_id=self.owned_id, alias='X2').exists())

    def test_default_minute_write_limit(self):
        quota = AgentRateState.objects.create(
            user=self.user, write_window_started_at=timezone.now(), write_count=299,
        )

        self.assertEqual(self._create_cst('X1').status_code, status.HTTP_201_CREATED)
        self.assertEqual(self._create_cst('X2').status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        quota.refresh_from_db()
        self.assertEqual(quota.write_count, 300)

    def test_default_hourly_write_limit(self):
        quota = AgentRateState.objects.create(
            user=self.user, write_hour_started_at=timezone.now(), write_hour_count=4999,
        )

        self.assertEqual(self._create_cst('X1').status_code, status.HTTP_201_CREATED)
        self.assertEqual(self._create_cst('X2').status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        quota.refresh_from_db()
        self.assertEqual(quota.write_hour_count, 5000)

    def test_schema_create_has_a_tighter_hourly_cap(self):
        quota = AgentRateState.objects.create(
            user=self.user, heavy_hour_started_at=timezone.now(), heavy_hour_count=49,
        )
        created = self.client.post(
            '/api/agents/rsforms',
            {'title': 'First', 'alias': 'A1'},
            format='json',
        )
        denied = self.client.post(
            '/api/agents/rsforms',
            {'title': 'Second', 'alias': 'A2'},
            format='json',
        )

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(denied.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(AgentActionLog.objects.filter(action='rsform.create').count(), 1)
        quota.refresh_from_db()
        self.assertEqual(quota.heavy_hour_count, 50)

    def test_invalid_mutation_is_logged_and_counts_toward_the_quota(self):
        with patch('apps.agents.services.quota.WRITE_PER_MINUTE', 1):
            invalid = self._create_cst_raw({})
            denied = self._create_cst('X1')

        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(denied.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertTrue(
            AgentActionLog.objects.filter(action='rsform.create_cst', status_code=400).exists()
        )

    def test_reads_are_capped_and_do_not_fill_the_action_log(self):
        with patch('apps.agents.services.quota.READ_PER_MINUTE', 2):
            first = self.client.get(f'/api/agents/rsforms/{self.owned_id}/details')
            second = self.client.get(f'/api/agents/rsforms/{self.owned_id}/details')
            denied = self.client.get(f'/api/agents/rsforms/{self.owned_id}/details')

        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(denied.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(AgentActionLog.objects.count(), 0)

    def test_over_quota_auth_uses_no_password_stretching_after_cache_reset(self):
        ''' Valid over-quota calls stay cheap and quotas survive a worker cache reset. '''
        with (
            patch('apps.agents.services.quota.READ_PER_MINUTE', 1),
            patch('hashlib.pbkdf2_hmac', side_effect=AssertionError('Slow Bearer verification')),
        ):
            # Include key creation so password stretching cannot return on either path.
            _key, secret = ApiKey.create_for_user(self.user, 'Fast')
            self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {secret}')
            self.assertEqual(
                self.client.get('/api/agents/library/active').status_code,
                status.HTTP_200_OK,
            )
            for _ in range(3):
                # A fresh worker has no local refusal cache but sees the DB quota.
                cache.clear()
                denied = self.client.get('/api/agents/library/active')
                self.assertEqual(denied.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_last_used_is_not_rewritten_on_every_call(self):
        self.client.get(f'/api/agents/rsforms/{self.owned_id}/details')
        key = ApiKey.objects.get(owner=self.user)
        key.refresh_from_db()
        stamped = key.last_used_at
        self.assertIsNotNone(stamped)

        with CaptureQueriesContext(connection) as ctx:
            self.client.get(f'/api/agents/rsforms/{self.owned_id}/details')
        updates = [
            query for query in ctx.captured_queries
            if 'UPDATE' in query['sql'] and 'agents_apikey' in query['sql']
        ]
        self.assertEqual(updates, [])
        key.refresh_from_db()
        self.assertEqual(key.last_used_at, stamped)

    def _create_cst_raw(self, payload: dict):
        return self.client.post(
            f'/api/agents/rsforms/{self.owned_id}/constituents',
            payload,
            format='json',
        )
