''' Testing API: agent changes of library location and access policy. '''
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from unittest.mock import patch

from django.core.cache import cache
from django.db import connection, connections, transaction
from django.test import TransactionTestCase, skipUnlessDBFeature
from rest_framework import status
from rest_framework.test import APIClient

from apps.agents.models import AgentActionLog, ApiKey
from apps.agents.views.attributes import AgentSetAccessPolicyView, AgentSetLocationView
from apps.library.models import AccessPolicy, Editor, LibraryItem, LibraryItemType
from apps.oss.models import OperationSchema, OperationType
from apps.rsform.models import RSForm
from apps.users.models import User
from shared.EndpointTester import EndpointTester, decl_endpoint


class TestAgentItemAttributes(EndpointTester):
    ''' Owner and staff can move an item and change its access policy. '''

    def setUp(self):
        super().setUp()
        cache.clear()
        self.owned = RSForm.create(
            title='Owned',
            alias='OWN',
            owner=self.user,
            location='/U/inbox',
            access_policy=AccessPolicy.PRIVATE,
        )
        self.owned_id = self.owned.model.pk
        self.shared = RSForm.create(
            title='Shared',
            alias='SHR',
            owner=self.user2,
            location='/S/shared',
            access_policy=AccessPolicy.PROTECTED,
        )
        Editor.add(self.shared.model.pk, self.user.pk)
        self.private_other = RSForm.create(
            title='Other',
            alias='OTH',
            owner=self.user2,
            location='/U/other',
            access_policy=AccessPolicy.PRIVATE,
        )
        self.key, secret = ApiKey.create_for_user(self.user, 'TestAgent')
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {secret}')

    def _logged(self, action: str, code: int = status.HTTP_200_OK, item_id: int | None = None) -> bool:
        rows = AgentActionLog.objects.filter(action=action, status_code=code, api_key=self.key)
        if item_id is not None:
            rows = rows.filter(item_id=item_id)
        return rows.exists()


    @decl_endpoint('/api/agents/library/{item}/set-location', method='patch')
    def test_set_location(self):
        time_update = self.owned.model.time_update
        target = '/S/Агентская автоматизация процессов'
        response = self.executeOK({'location': target}, item=self.owned_id)
        self.owned.model.refresh_from_db()
        self.assertEqual(self.owned.model.location, target)
        self.assertEqual(self.owned.model.time_update, time_update)
        self.assertEqual(response.data['location'], target)
        self.assertEqual(response.data['id'], self.owned_id)
        self.assertTrue(self._logged('library.set_location', item_id=self.owned_id))

        self.executeOK({'location': target}, item=self.owned_id)
        self.assertEqual(AgentActionLog.objects.filter(action='library.set_location').count(), 2)


    @decl_endpoint('/api/agents/library/{item}/set-location', method='patch')
    def test_guarded_model_move(self):
        item = LibraryItem.objects.create(item_type=LibraryItemType.RSMODEL, owner=self.user,
                                          title='Model', location='/U/old', read_only=True)
        data = {'location': '/U/Новое', 'expected_location': item.location,
                'expected_time_update': item.time_update.isoformat()}
        self.executeBadData({**data, 'expected_location': None}, item=item.pk)
        self.executeBadData({**data, 'expected_time_update': 'bad'}, item=item.pk)
        self.executeBadData({**data, 'owner': self.user2.pk}, item=item.pk)
        self.executeForbidden(data, item=self.shared.model.pk)
        self.key.scopes = ['read']
        self.key.save()
        self.executeForbidden(data, item=item.pk)
        self.key.scopes = ['read', 'write']
        self.key.save()
        response = self.executeOK(data, item=item.pk)
        self.assertEqual(response.data['location'], data['location'])
        self.assertTrue(response.data['read_only'])
        self.assertTrue(self._logged('library.set_location', item_id=item.pk))

    @decl_endpoint('/api/agents/library/{item}/set-location', method='patch')
    def test_set_location_denied(self):
        data = {'location': '/S/moved'}
        self.executeBadData({'location': 'invalid'}, item=self.owned_id)
        self.executeBadData({}, item=self.owned_id)
        self.executeNotFound(data, item=999999)
        self.executeForbidden(data, item=self.shared.model.pk)
        self.executeForbidden(data, item=self.private_other.model.pk)

        self.owned.model.read_only = True
        self.owned.model.save(update_fields=['read_only'])
        self.executeOK(data, item=self.owned_id)
        self.owned.model.refresh_from_db()
        self.assertEqual(self.owned.model.location, data['location'])

        self.owned.model.location = '/U/inbox'
        self.owned.model.save(update_fields=['location'])
        self.executeForbidden({'location': '/L'}, item=self.owned_id)
        self.owned.model.refresh_from_db()
        self.assertEqual(self.owned.model.location, '/U/inbox')
        self.shared.model.refresh_from_db()
        self.assertEqual(self.shared.model.location, '/S/shared')
        self.assertTrue(self._logged('library.set_location', status.HTTP_403_FORBIDDEN))
        self.assertTrue(self._logged('library.set_location', status.HTTP_400_BAD_REQUEST))


    @decl_endpoint('/api/agents/library/{item}/set-location', method='patch')
    def test_set_location_staff(self):
        self.toggle_admin(True)
        response = self.executeOK({'location': '/L/catalog'}, item=self.private_other.model.pk)
        self.private_other.model.refresh_from_db()
        self.assertEqual(self.private_other.model.location, '/L/catalog')
        self.assertEqual(response.data['location'], '/L/catalog')


    @decl_endpoint('/api/agents/library/{item}/set-location', method='patch')
    def test_set_location_requires_api_key(self):
        self.client.credentials()
        self.client.force_authenticate(user=self.user)
        self.executeForbidden({'location': '/S/moved'}, item=self.owned_id)
        self.owned.model.refresh_from_db()
        self.assertEqual(self.owned.model.location, '/U/inbox')
        self.assertFalse(AgentActionLog.objects.filter(action='library.set_location').exists())


    @decl_endpoint('/api/agents/library/{item}/set-access-policy', method='patch')
    def test_set_access_policy(self):
        time_update = self.owned.model.time_update
        response = self.executeOK(
            {'access_policy': AccessPolicy.PROTECTED},
            item=self.owned_id,
        )
        self.owned.model.refresh_from_db()
        self.assertEqual(self.owned.model.access_policy, AccessPolicy.PROTECTED)
        self.assertEqual(self.owned.model.time_update, time_update)
        self.assertEqual(response.data['access_policy'], AccessPolicy.PROTECTED)
        self.assertTrue(self._logged('library.set_access_policy', item_id=self.owned_id))

        self.executeOK({'access_policy': AccessPolicy.PROTECTED}, item=self.owned_id)


    @decl_endpoint('/api/agents/library/{item}/set-access-policy', method='patch')
    def test_set_access_policy_denied(self):
        data = {'access_policy': AccessPolicy.PRIVATE}
        self.executeBadData({'access_policy': 'invalid'}, item=self.owned_id)
        self.executeNotFound(data, item=999999)
        self.executeForbidden(data, item=self.shared.model.pk)
        self.executeForbidden(data, item=self.private_other.model.pk)
        self.shared.model.refresh_from_db()
        self.assertEqual(self.shared.model.access_policy, AccessPolicy.PROTECTED)
        self.assertTrue(self._logged('library.set_access_policy', status.HTTP_403_FORBIDDEN))


    @decl_endpoint('/api/agents/library/{item}/set-access-policy', method='patch')
    def test_set_access_policy_staff(self):
        self.toggle_admin(True)
        self.executeOK({'access_policy': AccessPolicy.PUBLIC}, item=self.private_other.model.pk)
        self.private_other.model.refresh_from_db()
        self.assertEqual(self.private_other.model.access_policy, AccessPolicy.PUBLIC)


    @decl_endpoint('/api/agents/library/{item}/set-location', method='patch')
    def test_oss_owned_results_follow_attributes(self):
        oss = OperationSchema.create(
            title='OSS',
            alias='OSS',
            owner=self.user,
            location='/S/old',
            access_policy=AccessPolicy.PUBLIC,
        )
        owned_input = oss.create_operation(alias='1', operation_type=OperationType.INPUT)
        owned_schema = OperationSchema.create_input(oss.model.pk, owned_input)
        other = RSForm.create(
            title='Foreign',
            alias='FRN',
            owner=self.user2,
            location='/S/old',
            access_policy=AccessPolicy.PUBLIC,
        )
        oss.create_operation(
            alias='2',
            operation_type=OperationType.INPUT,
            result=other.model,
        )
        aside = RSForm.create(
            title='Aside',
            alias='ASD',
            owner=self.user,
            location='/U/aside',
            access_policy=AccessPolicy.PUBLIC,
        )
        oss.create_operation(
            alias='3',
            operation_type=OperationType.INPUT,
            result=aside.model,
        )

        target = '/S/Агентская автоматизация процессов'
        data = {'location': target, 'expected_location': oss.model.location,
                'expected_time_update': oss.model.time_update.isoformat()}
        url = f'/api/agents/library/{oss.model.pk}/set-location'
        stale = {**data, 'expected_time_update': '2000-01-01T00:00:00Z'}
        self.assertEqual(self.client.patch(url, stale, format='json').status_code, 409)
        owned_schema.refresh_from_db()
        self.assertEqual(owned_schema.location, '/S/old')
        self.executeOK(data, item=oss.model.pk)
        # Same content revision, but a second writer still expects the original folder.
        stale = {**data, 'location': '/U/another'}
        self.assertEqual(self.client.patch(url, stale, format='json').status_code, 409)
        self.assertTrue(self._logged('library.set_location', 409))

        oss.model.refresh_from_db()
        owned_schema.refresh_from_db()
        other.model.refresh_from_db()
        aside.model.refresh_from_db()
        self.assertEqual(oss.model.location, target)
        self.assertEqual(oss.model.time_update.isoformat(), data['expected_time_update'])
        self.assertEqual(owned_schema.location, target)
        self.assertEqual(other.model.location, '/S/old')
        self.assertEqual(aside.model.location, '/U/aside')

        self.endpoint_mask = '/api/agents/library/{item}/set-access-policy'
        self.method = 'patch'
        self.executeOK({'access_policy': AccessPolicy.PROTECTED}, item=oss.model.pk)
        for row in (oss.model, owned_schema, other.model, aside.model):
            row.refresh_from_db()
        self.assertEqual(oss.model.access_policy, AccessPolicy.PROTECTED)
        self.assertEqual(owned_schema.access_policy, AccessPolicy.PROTECTED)
        self.assertEqual(other.model.access_policy, AccessPolicy.PUBLIC)
        self.assertEqual(aside.model.access_policy, AccessPolicy.PUBLIC)
        self.assertFalse(LibraryItem.objects.filter(pk=owned_schema.pk, location='/S/old').exists())


    @decl_endpoint('/api/agents/library/{item}/set-location', method='patch')
    def test_set_location_locks_the_row(self):
        ''' The owner check and the write share one transaction that locks the row. '''
        outer = len(connection.atomic_blocks)
        depths: list[int] = []
        real = LibraryItem.objects.select_for_update

        def tracked(*args, **kwargs):
            depths.append(len(connection.atomic_blocks))
            return real(*args, **kwargs)

        with patch.object(LibraryItem.objects, 'select_for_update', side_effect=tracked):
            self.executeOK({'location': '/S/locked'}, item=self.owned_id)
        self.assertGreaterEqual(len(depths), 1)
        self.assertTrue(all(depth > outer for depth in depths))
        self.owned.model.refresh_from_db()
        self.assertEqual(self.owned.model.location, '/S/locked')


    def test_attribute_routes_are_not_heavy(self):
        self.assertFalse(AgentSetLocationView.agent_heavy)
        self.assertFalse(AgentSetAccessPolicyView.agent_heavy)
        self.assertEqual(AgentSetLocationView.agent_action, 'library.set_location')
        self.assertEqual(AgentSetAccessPolicyView.agent_action, 'library.set_access_policy')

    def _patch_card(self, item, **fields):
        return self.client.patch(f'/api/agents/library/{item.pk}', {
            'expected_time_update': item.time_update.isoformat(), **fields
        }, format='json')

    def test_card_metadata_and_permissions(self):
        item = self.shared.model
        self.assertFalse(self.client.get(f'/api/agents/library/{item.pk}/access').data['can_manage'])
        for field in ({'visible': False}, {'read_only': True}, {'owner': self.user.pk}):
            self.assertEqual(self._patch_card(item, alias='forbidden', **field).status_code, 403)
        item.refresh_from_db()
        self.assertEqual(item.alias, 'SHR')
        response = self._patch_card(item, alias='A' * 255, title='New', description='  note  ')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self._patch_card(item, alias='stale').status_code, 409)
        item.refresh_from_db()
        self.assertEqual((item.alias, item.title, item.description), ('A' * 255, 'New', '  note  '))
        self.assertTrue(self._logged('library.update', item_id=item.pk))
        self.assertEqual(self._patch_card(self.private_other.model, title='Blocked').status_code, 403)

    def test_card_validation_and_scope(self):
        item = self.owned.model
        for fields in ({}, {'visible': 'false'}, {'read_only': 1}, {'owner': True}, {'owner': 999999},
                       {'title': ' '}, {'description': 1}, {'alias': None}, {'location': '/L'}, {'items': []}):
            self.assertEqual(self._patch_card(item, **fields).status_code, 400, fields)
        self.assertEqual(self.client.patch(f'/api/agents/library/{item.pk}', {'alias': 'A'}).status_code, 400)
        self.key.scopes = ['read']
        self.key.save()
        self.assertEqual(self._patch_card(item, visible=False).status_code, 403)
        self.client.credentials()
        self.assertIn(self._patch_card(item, visible=False).status_code, (401, 403))

    def test_card_model_and_lock(self):
        item = LibraryItem.objects.create(item_type=LibraryItemType.RSMODEL, owner=self.user2, title='Model')
        self.toggle_admin(True)
        self.assertEqual(self._patch_card(item, alias='M', visible=False, read_only=True).status_code, 200)
        item.refresh_from_db()
        self.assertTrue(item.read_only)
        self.assertFalse(item.visible)
        self.assertEqual(item.alias, 'M')
        access = self.client.get(f'/api/agents/library/{item.pk}/access').data
        self.assertTrue(access['can_manage'])
        self.assertTrue(access['read_only'])
        self.assertFalse(access['visible'])
        self.assertFalse(access['can_write'])
        self.assertEqual(self._patch_card(item, alias='blocked', read_only=False).status_code, 403)
        self.assertEqual(self._patch_card(item, read_only=False).status_code, 200)
        item.refresh_from_db()
        self.assertFalse(item.read_only)
        self.assertEqual(item.alias, 'M')

    def test_card_does_not_edit_foreign_or_locked_graphs(self):
        item = self.owned.model
        for owner in (self.user, self.user2):
            graph = OperationSchema.create(title='Graph', owner=owner, read_only=owner == self.user,
                                           access_policy=AccessPolicy.PRIVATE)
            graph.create_operation(alias='Local', operation_type=OperationType.INPUT, result=item)
        self.assertEqual(self._patch_card(item, alias='New').status_code, 200)
        self.assertEqual(item.producer.filter(alias='Local').count(), 2)

    def test_card_graph_and_transfer(self):
        oss = OperationSchema.create(title='Graph', alias='G', owner=self.user,
                                     location='/U/inbox', access_policy=AccessPolicy.PRIVATE)
        op = oss.create_operation(alias='Old', operation_type=OperationType.INPUT)
        child = OperationSchema.create_input(oss.model.pk, op)
        op.description = 'Specific to this graph'
        op.save()
        other = self.shared.model
        oss.create_operation(alias='External', operation_type=OperationType.INPUT, result=other)
        self.assertEqual(self._patch_card(child, alias='New', visible=True).status_code, 200)
        op.refresh_from_db()
        self.assertEqual((op.alias, op.description), ('New', 'Specific to this graph'))
        self.assertEqual(self._patch_card(oss.model, alias='stale').status_code, 409)
        oss.model.refresh_from_db()
        response = self._patch_card(oss.model, title='Graph 2', owner=self.user2.pk, read_only=True, visible=False)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['cascaded'], 1)
        self.assertEqual(set(response.data), {'id', 'time_update', 'cascaded'})
        child.refresh_from_db()
        other.refresh_from_db()
        self.assertEqual(child.owner_id, self.user2.pk)
        self.assertTrue(child.visible)
        self.assertTrue(child.read_only)
        self.assertFalse(other.read_only)
        self.assertEqual(self._patch_card(oss.model, read_only=False).status_code, 403)


@skipUnlessDBFeature('has_select_for_update_nowait')
class TestConcurrentCardUpdate(TransactionTestCase):
    ''' A schema writer waiting for an OSS must leave its result available to the cascade. '''

    def test_oss_move_skips_result_moved_while_waiting_for_lock(self):
        cache.clear()
        user = User.objects.create(username='Mover')
        _, secret = ApiKey.create_for_user(user, 'Move')
        graph = OperationSchema.create(title='Graph', owner=user, location='/U/source')
        op = graph.create_operation(alias='Input', operation_type=OperationType.INPUT)
        child = OperationSchema.create_input(graph.model.pk, op)
        waiting = Event()

        def observe_result_lock(execute, sql, params, many, context):
            if 'FOR UPDATE' in sql and 'oss_operation' in sql:
                waiting.set()
            return execute(sql, params, many, context)

        def move():
            client = APIClient()
            client.credentials(HTTP_AUTHORIZATION=f'Bearer {secret}')
            try:
                with connection.execute_wrapper(observe_result_lock):
                    return client.patch(f'/api/agents/library/{graph.model.pk}/set-location', {
                        'expected_location': '/U/source', 'location': '/U/target',
                        'expected_time_update': graph.model.time_update.isoformat(),
                    }, format='json')
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=1) as executor:
            with transaction.atomic():
                LibraryItem.objects.filter(pk=child.pk).update(location='/U/elsewhere')
                future = executor.submit(move)
                self.assertTrue(waiting.wait(timeout=10), 'Move did not attempt to lock the result.')
            self.assertEqual(future.result(timeout=15).status_code, 200)
        graph.model.refresh_from_db()
        child.refresh_from_db()
        self.assertEqual((graph.model.location, child.location), ('/U/target', '/U/elsewhere'))

    def test_graph_lock_precedes_result_and_permissions_are_rechecked(self):
        cache.clear()
        user = User.objects.create(username='Card editor')
        _, secret = ApiKey.create_for_user(user, 'Rename')
        _, manager = ApiKey.create_for_user(user, 'Lock')
        graph = OperationSchema.create(title='Graph', owner=user)
        op = graph.create_operation(alias='Before', operation_type=OperationType.INPUT)
        child = OperationSchema.create_input(graph.model.pk, op)
        waiting = Event()

        def observe_graph_lock(execute, sql, params, many, context):
            if 'FOR UPDATE' in sql and 'oss_operation' in sql:
                waiting.set()
            return execute(sql, params, many, context)

        def rename():
            client = APIClient()
            client.credentials(HTTP_AUTHORIZATION=f'Bearer {secret}')
            try:
                with connection.execute_wrapper(observe_graph_lock):
                    return client.patch(f'/api/agents/library/{child.pk}', {
                        'expected_time_update': child.time_update.isoformat(), 'alias': 'After',
                    }, format='json')
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=1) as executor:
            with transaction.atomic():
                locked = LibraryItem.objects.select_for_update().get(pk=graph.model.pk)
                future = executor.submit(rename)
                self.assertTrue(waiting.wait(timeout=10), 'Rename did not attempt to lock the graph.')
                LibraryItem.objects.select_for_update(nowait=True).get(pk=child.pk)
                client = APIClient()
                client.credentials(HTTP_AUTHORIZATION=f'Bearer {manager}')
                response = client.patch(f'/api/agents/library/{locked.pk}', {
                    'expected_time_update': locked.time_update.isoformat(), 'read_only': True,
                }, format='json')
                self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(future.result(timeout=15).status_code, 403)
        child.refresh_from_db()
        op.refresh_from_db()
        self.assertTrue(child.read_only)
        self.assertEqual((child.alias, op.alias), ('Before', 'Before'))
