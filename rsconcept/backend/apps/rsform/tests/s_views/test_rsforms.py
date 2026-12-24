''' Testing API: RSForms. '''
import os
from datetime import timedelta
from unittest.mock import patch

from cctext import ReferenceType
from django.utils import timezone
from rest_framework import status

from apps.library.models import AccessPolicy, LibraryItem, LibraryItemType, LocationHead
from apps.oss.models import Operation, OperationSchema, OperationType
from apps.rsform.models import Attribution, Constituenta, CstType, RSForm
from shared.EndpointTester import EndpointTester, decl_endpoint
from shared.portal_json import PORTAL_JSON_CONTRACT_VERSION
from shared.testing_utils import response_contains


class TestRSFormViewset(EndpointTester):
    ''' Testing RSForm view. '''

    def setUp(self):
        super().setUp()
        self.owned = RSForm.create(title='Test', alias='T1', owner=self.user)
        self.owned_id = self.owned.model.pk
        self.unowned = RSForm.create(title='Test2', alias='T2')
        self.unowned_id = self.unowned.model.pk
        self.private = RSForm.create(title='Test2', alias='T2', access_policy=AccessPolicy.PRIVATE)
        self.private_id = self.private.model.pk


    @decl_endpoint('/api/rsforms/create-from-data', method='post')
    def test_create_rsform_from_data(self):
        data = {
            'item_data': {
                'title': 'Sandbox schema',
                'alias': 'SB1',
                'description': 'created from sandbox',
                'location': LocationHead.PROJECTS,
                'access_policy': AccessPolicy.PROTECTED,
                'visible': False,
                'read_only': True
            },
            'schema_data': {
                'items': [
                    {
                        'id': 101,
                        'alias': 'X1',
                        'convention': '',
                        'crucial': False,
                        'cst_type': CstType.BASE,
                        'definition_formal': '',
                        'definition_raw': '',
                        'definition_resolved': '',
                        'term_raw': 'человек',
                        'term_resolved': '',
                        'term_forms': []
                    },
                    {
                        'id': 102,
                        'alias': 'D1',
                        'convention': '',
                        'crucial': True,
                        'cst_type': CstType.TERM,
                        'typification_manual': '\u212c(X1)',
                        'definition_formal': 'X1',
                        'definition_raw': '',
                        'definition_resolved': '',
                        'term_raw': '',
                        'term_resolved': '',
                        'term_forms': []
                    }
                ],
                'attribution': [{
                    'container': 102,
                    'attribute': 101
                }]
            }
        }
        response = self.executeCreated(data)
        self.assertEqual(response.data['owner'], self.user.pk)
        self.assertEqual(response.data['title'], data['item_data']['title'])
        self.assertEqual(response.data['alias'], data['item_data']['alias'])
        self.assertEqual(response.data['location'], data['item_data']['location'])

        created = RSForm(LibraryItem.objects.get(pk=response.data['id']))
        created_items = list(created.constituentsQ().order_by('order'))
        self.assertEqual(len(created_items), 2)
        self.assertEqual(created_items[0].alias, 'X1')
        self.assertEqual(created_items[0].term_resolved, 'человек')
        self.assertEqual(created_items[0].typification_manual, '')
        self.assertEqual(created_items[1].alias, 'D1')
        self.assertEqual(created_items[1].definition_formal, 'X1')
        self.assertEqual(created_items[1].typification_manual, '\u212c(X1)')
        self.assertTrue(created_items[1].crucial)

        Attribution = created.constituentsQ().model._meta.apps.get_model('rsform', 'Attribution')
        self.assertEqual(Attribution.objects.filter(container__schema_id=created.model.pk).count(), 1)

        legacy = self.client.post('/api/rsforms/create-from-sandbox', data, format='json')
        self.assertEqual(legacy.status_code, status.HTTP_201_CREATED, legacy.data)
        for field in ('title', 'alias', 'location', 'owner'):
            self.assertEqual(legacy.data[field], response.data[field])
        legacy_items = Constituenta.objects.filter(schema_id=legacy.data['id']).order_by('order')
        self.assertEqual(list(legacy_items.values_list('alias', 'definition_formal')),
                         [(item.alias, item.definition_formal) for item in created_items])

    @decl_endpoint('/api/rsforms/create-from-data', method='post')
    def test_create_rsform_from_data_rejects_invalid_alias(self):
        data = {
            'item_data': {
                'title': 'Sandbox schema',
                'alias': 'SB2',
                'description': '',
            },
            'schema_data': {
                'items': [{
                    'id': 201,
                    'alias': 'D1',
                    'convention': '',
                    'crucial': False,
                    'cst_type': CstType.BASE,
                    'definition_formal': '',
                    'definition_raw': '',
                    'definition_resolved': '',
                    'term_raw': '',
                    'term_resolved': '',
                    'term_forms': []
                }],
                'attribution': []
            }
        }
        self.executeBadData(data)

    @decl_endpoint('/api/rsforms/create-from-data', method='post')
    def test_create_rsform_from_data_rejects_duplicate_alias(self):
        duplicate_alias = 'X1'
        base_item = {
            'convention': '',
            'crucial': False,
            'definition_formal': '',
            'definition_raw': '',
            'definition_resolved': '',
            'term_raw': '',
            'term_resolved': '',
            'term_forms': []
        }
        data = {
            'item_data': {
                'title': 'Sandbox schema',
                'alias': 'SB3',
                'description': '',
            },
            'schema_data': {
                'items': [
                    {
                        **base_item,
                        'id': 301,
                        'alias': duplicate_alias,
                        'cst_type': CstType.BASE,
                    },
                    {
                        **base_item,
                        'id': 302,
                        'alias': duplicate_alias,
                        'cst_type': CstType.BASE,
                    }
                ],
                'attribution': []
            }
        }
        self.executeBadData(data)


    @decl_endpoint('/api/rsforms/create-from-data', method='post')
    def test_create_rsform_from_data_rejects_shared_library_for_non_staff(self):
        data = {
            'item_data': {
                'title': 'Sandbox',
                'alias': 'SB',
                'description': '',
                'location': LocationHead.LIBRARY,
            },
            'schema_data': {
                'items': [{
                    'id': 1,
                    'alias': 'X1',
                    'cst_type': CstType.BASE,
                }],
                'attribution': []
            }
        }
        self.executeBadData(data)


    @decl_endpoint('/api/rsforms', method='get')
    def test_list_rsforms(self):
        oss = LibraryItem.objects.create(
            item_type=LibraryItemType.OPERATION_SCHEMA,
            title='Test3',
            location=LocationHead.COMMON,
            access_policy=AccessPolicy.PUBLIC
        )
        private = RSForm.create(
            title='Private',
            alias='PRIV',
            access_policy=AccessPolicy.PRIVATE,
            owner=self.user2
        )
        # Place unowned schema in common public catalog so list can include it
        self.unowned.model.location = LocationHead.COMMON
        self.unowned.model.access_policy = AccessPolicy.PUBLIC
        self.unowned.model.save()

        response = self.executeOK()
        self.assertFalse(response_contains(response, oss))
        self.assertTrue(response_contains(response, self.unowned.model))
        self.assertTrue(response_contains(response, self.owned.model))
        self.assertFalse(response_contains(response, private.model))

        self.logout()
        response = self.executeOK()
        self.assertTrue(response_contains(response, self.unowned.model))
        self.assertFalse(response_contains(response, self.owned.model))
        self.assertFalse(response_contains(response, private.model))


    @decl_endpoint('/api/rsforms/{item}/contents', method='get')
    def test_contents(self):
        response = self.executeOK(item=self.owned_id)
        self.assertEqual(response.data['owner'], self.owned.model.owner.pk)
        self.assertEqual(response.data['title'], self.owned.model.title)
        self.assertEqual(response.data['alias'], self.owned.model.alias)
        self.assertEqual(response.data['location'], self.owned.model.location)
        self.assertEqual(response.data['access_policy'], self.owned.model.access_policy)
        self.assertEqual(response.data['visible'], self.owned.model.visible)


    @decl_endpoint('/api/rsforms/{item}/details', method='get')
    def test_details(self):
        x1 = self.owned.insert_last(
            alias='X1',
            term_raw='человек',
            term_resolved='человек'
        )
        x2 = self.owned.insert_last(
            alias='X2',
            term_raw='@{X1|plur}',
            term_resolved='люди'
        )

        response = self.executeOK(item=self.owned_id)
        self.assertEqual(response.data['owner'], self.owned.model.owner.pk)
        self.assertEqual(response.data['title'], self.owned.model.title)
        self.assertEqual(response.data['alias'], self.owned.model.alias)
        self.assertEqual(response.data['location'], self.owned.model.location)
        self.assertEqual(response.data['access_policy'], self.owned.model.access_policy)
        self.assertEqual(response.data['visible'], self.owned.model.visible)

        self.assertEqual(len(response.data['items']), 2)
        self.assertEqual(response.data['items'][0]['id'], x1.pk)
        self.assertEqual(response.data['items'][0]['term_raw'], x1.term_raw)
        self.assertEqual(response.data['items'][0]['term_resolved'], x1.term_resolved)
        self.assertEqual(response.data['items'][1]['id'], x2.pk)
        self.assertEqual(response.data['items'][1]['term_raw'], x2.term_raw)
        self.assertEqual(response.data['items'][1]['term_resolved'], x2.term_resolved)
        self.assertEqual(response.data['editors'], [])
        self.assertEqual(response.data['inheritance'], [])
        self.assertEqual(response.data['oss'], [])
        self.assertEqual(response.data['is_produced'], False)

        self.executeOK(item=self.unowned_id)
        self.executeForbidden(item=self.private_id)

        self.logout()
        self.executeOK(item=self.owned_id)
        self.executeOK(item=self.unowned_id)
        self.executeForbidden(item=self.private_id)


    @decl_endpoint('/api/rsforms/{item}', method='get')
    def test_retrieve_private_forbidden(self):
        self.executeForbidden(item=self.private_id)
        self.logout()
        self.executeForbidden(item=self.private_id)


    @decl_endpoint('/api/rsforms/{item}/load-json', method='patch')
    def test_load_json(self):
        x1 = self.owned.insert_last(alias='X1')
        data = {
            'contract_version': PORTAL_JSON_CONTRACT_VERSION,
            'title': 'Imported title',
            'alias': 'IMP',
            'description': 'Imported description',
            'items': [{
                'id': x1.pk,
                'alias': 'X2',
                'convention': 'loaded',
                'crucial': True,
                'cst_type': CstType.BASE,
                'definition_formal': '',
                'typification_manual': '',
                'value_is_property': False,
                'definition_raw': '',
                'definition_resolved': '',
                'term_raw': 'entity',
                'term_resolved': 'entity',
                'term_forms': []
            }],
            'attribution': []
        }

        response = self.executeOK(item=self.owned_id, data=data)
        self.assertEqual(response.data['title'], 'Imported title')
        self.assertEqual(response.data['alias'], 'IMP')
        self.assertEqual(response.data['description'], 'Imported description')
        self.assertEqual(response.data['items'][0]['alias'], 'X2')
        self.assertEqual(response.data['items'][0]['convention'], 'loaded')

        self.owned.model.refresh_from_db()
        self.assertEqual(self.owned.model.title, 'Imported title')
        self.assertEqual(self.owned.model.alias, 'IMP')
        self.assertEqual(self.owned.model.description, 'Imported description')

        x1.refresh_from_db()
        self.assertEqual(x1.alias, 'X2')
        self.assertTrue(x1.crucial)

        self.executeForbidden(item=self.unowned_id, data=data)
        self.executeBadData(item=self.owned_id, data={'items': [{}]})
        bad_version = {**data, 'contract_version': '0.0.0'}
        self.executeBadData(item=self.owned_id, data=bad_version)

        bad_alias = {
            **data,
            'items': [{**data['items'][0], 'alias': 'D1'}]
        }
        self.executeBadData(item=self.owned_id, data=bad_alias)


    @decl_endpoint('/api/rsforms/{item}/load-json', method='patch')
    def test_load_json_saves_attributions(self):
        x1 = self.owned.insert_last(alias='X1')
        n1 = self.owned.insert_last(alias='N1')
        Attribution.objects.create(container=n1, attribute=x1)
        base = {
            'convention': '',
            'crucial': False,
            'definition_formal': '',
            'typification_manual': '',
            'value_is_property': False,
            'definition_raw': '',
            'definition_resolved': '',
            'term_raw': '',
            'term_resolved': '',
            'term_forms': []
        }
        data = {
            'contract_version': PORTAL_JSON_CONTRACT_VERSION,
            'title': 'Imported title',
            'alias': 'IMP',
            'description': '',
            'items': [
                {**base, 'id': x1.pk, 'alias': 'X1', 'cst_type': CstType.BASE},
                {**base, 'id': n1.pk, 'alias': 'N1', 'cst_type': CstType.NOMINAL},
            ],
            'attribution': [{'container': n1.pk, 'attribute': x1.pk}]
        }
        response = self.executeOK(item=self.owned_id, data=data)
        self.assertEqual(len(response.data['attribution']), 1)
        self.assertEqual(response.data['attribution'][0]['container'], n1.pk)
        self.assertEqual(response.data['attribution'][0]['attribute'], x1.pk)
        self.assertEqual(Attribution.objects.filter(container__schema_id=self.owned_id).count(), 1)

        fresh_id = 900_001
        attribute_id = 900_002
        created = {
            **data,
            'items': [
                {**base, 'id': fresh_id, 'alias': 'X1', 'cst_type': CstType.BASE},
                {**base, 'id': attribute_id, 'alias': 'N1', 'cst_type': CstType.NOMINAL},
            ],
            'attribution': [{'container': attribute_id, 'attribute': fresh_id}]
        }
        response = self.executeOK(item=self.owned_id, data=created)
        self.assertEqual(Attribution.objects.filter(container__schema_id=self.owned_id).count(), 1)
        saved = Attribution.objects.get(container__schema_id=self.owned_id)
        self.assertEqual(saved.container.alias, 'N1')
        self.assertEqual(saved.attribute.alias, 'X1')

        unknown = {
            **created,
            'attribution': [{'container': fresh_id, 'attribute': 1}]
        }
        self.executeBadData(item=self.owned_id, data=unknown)

        duplicated = {
            **created,
            'items': [
                {**base, 'id': fresh_id, 'alias': 'X1', 'cst_type': CstType.BASE},
                {**base, 'id': fresh_id, 'alias': 'N1', 'cst_type': CstType.NOMINAL},
            ],
            'attribution': []
        }
        self.executeBadData(item=self.owned_id, data=duplicated)
        self.assertEqual(Attribution.objects.filter(container__schema_id=self.owned_id).count(), 1)

    @decl_endpoint('/api/rsforms/{item}/load-json', method='patch')
    def test_load_json_ignores_external_resolved_terms(self):
        '''JSON import must recompute resolved texts, not trust payload values.'''
        x1 = self.owned.insert_last(alias='X1')
        data = {
            'contract_version': PORTAL_JSON_CONTRACT_VERSION,
            'title': 'Imported title',
            'alias': 'IMP',
            'description': 'Imported description',
            'items': [{
                'id': x1.pk,
                'alias': 'S1',
                'convention': '',
                'crucial': False,
                'cst_type': CstType.STRUCTURED,
                'definition_formal': 'ℬ(X1)',
                'typification_manual': '',
                'value_is_property': False,
                'definition_raw': '',
                'definition_resolved': 'stale definition',
                'term_raw': '@{D3|plur,nomn}',
                'term_resolved': 'простые универсальные множества',
                'term_forms': []
            }],
            'attribution': []
        }
        response = self.executeOK(item=self.owned_id, data=data)
        item = response.data['items'][0]
        self.assertEqual(item['term_raw'], '@{D3|plur,nomn}')
        self.assertNotEqual(item['term_resolved'], 'простые универсальные множества')
        self.assertIn('D3', item['term_resolved'])
        self.assertNotEqual(item['definition_resolved'], 'stale definition')

    @decl_endpoint('/api/rsforms/{item}/load-json', method='patch')
    def test_load_json_rejects_duplicate_alias(self):
        duplicate_alias = 'X1'
        x1 = self.owned.insert_last(alias='X1')
        x2 = self.owned.insert_last(alias='X2')
        base_item = {
            'convention': '',
            'crucial': False,
            'definition_formal': '',
            'typification_manual': '',
            'value_is_property': False,
            'definition_raw': '',
            'definition_resolved': '',
            'term_raw': '',
            'term_resolved': '',
            'term_forms': []
        }
        data = {
            'contract_version': PORTAL_JSON_CONTRACT_VERSION,
            'title': 'Imported title',
            'alias': 'IMP',
            'description': 'Imported description',
            'items': [
                {**base_item, 'id': x1.pk, 'alias': duplicate_alias, 'cst_type': CstType.BASE},
                {**base_item, 'id': x2.pk, 'alias': duplicate_alias, 'cst_type': CstType.BASE},
            ],
            'attribution': []
        }
        self.executeBadData(item=self.owned_id, data=data)


    @decl_endpoint('/api/rsforms/{item}/details', method='get')
    def test_is_produced_true(self):
        Operation.objects.create(
            oss=self.unowned.model,
            result=self.owned.model,
            operation_type=OperationType.SYNTHESIS
        )
        response = self.executeOK(item=self.owned_id)
        self.assertEqual(response.data['is_produced'], True)


    @decl_endpoint('/api/rsforms/{item}/resolve', method='post')
    def test_resolve(self):
        x1 = self.owned.insert_last(
            alias='X1',
            term_resolved='синий слон'
        )

        data = {'text': '@{1|редкий} @{X1|plur,datv}'}
        response = self.executeOK(data, item=self.owned_id)
        self.assertEqual(response.data['input'], '@{1|редкий} @{X1|plur,datv}')
        self.assertEqual(response.data['output'], 'редким синим слонам')
        self.assertEqual(len(response.data['refs']), 2)
        self.assertEqual(response.data['refs'][0]['type'], ReferenceType.syntactic.value)
        self.assertEqual(response.data['refs'][0]['resolved'], 'редким')
        self.assertEqual(response.data['refs'][0]['data']['offset'], 1)
        self.assertEqual(response.data['refs'][0]['data']['nominal'], 'редкий')
        self.assertEqual(response.data['refs'][0]['pos_input']['start'], 0)
        self.assertEqual(response.data['refs'][0]['pos_input']['finish'], 11)
        self.assertEqual(response.data['refs'][0]['pos_output']['start'], 0)
        self.assertEqual(response.data['refs'][0]['pos_output']['finish'], 6)
        self.assertEqual(response.data['refs'][1]['type'], ReferenceType.entity.value)
        self.assertEqual(response.data['refs'][1]['resolved'], 'синим слонам')
        self.assertEqual(response.data['refs'][1]['data']['entity'], 'X1')
        self.assertEqual(response.data['refs'][1]['data']['form'], 'plur,datv')
        self.assertEqual(response.data['refs'][1]['pos_input']['start'], 12)
        self.assertEqual(response.data['refs'][1]['pos_input']['finish'], 27)
        self.assertEqual(response.data['refs'][1]['pos_output']['start'], 7)
        self.assertEqual(response.data['refs'][1]['pos_output']['finish'], 19)

    @decl_endpoint('/api/rsforms/{item}/resolve', method='post')
    def test_resolve_forbidden(self):
        ''' ItemAnyone object checks must run (uses get_object), not pk alone. '''
        self.private.insert_last(alias='X1', term_resolved='секрет')
        data = {'text': '@{X1}'}
        self.executeForbidden(data, item=self.private_id)
        self.logout()
        self.executeForbidden(data, item=self.private_id)
        self.executeOK(data, item=self.unowned_id)

    @decl_endpoint('/api/rsforms/{item}/substitute', method='patch')
    def test_substitute_multiple(self):
        self.set_params(item=self.owned_id)

        x1 = self.owned.insert_last('X1')
        x2 = self.owned.insert_last('X2')
        d1 = self.owned.insert_last('D1')
        d2 = self.owned.insert_last('D2')
        d3 = self.owned.insert_last(
            alias='D3',
            definition_formal=r'X1 \ X2'
        )

        data = {'substitutions': []}
        self.executeBadData(data)

        data = {'substitutions': [
            {
                'original': x1.pk,
                'substitution': d1.pk
            },
            {
                'original': x1.pk,
                'substitution': d2.pk
            }
        ]}
        self.executeBadData(data)

        data = {'substitutions': [
            {
                'original': x1.pk,
                'substitution': d1.pk
            },
            {
                'original': x2.pk,
                'substitution': d2.pk
            }
        ]}
        self.executeOK(data, item=self.owned_id)
        d3.refresh_from_db()
        self.assertEqual(d3.definition_formal, r'D1 \ D2')


    @decl_endpoint('/api/rsforms/{item}/substitute', method='patch')
    def test_substitute_with_attributions(self):
        self.set_params(item=self.owned_id)

        # Create two base items
        x1 = self.owned.insert_last('X1')
        x2 = self.owned.insert_last('X2')

        # Create two attributes to be attributions
        a1 = self.owned.insert_last('X3', cst_type=CstType.BASE)
        a2 = self.owned.insert_last('X4', cst_type=CstType.BASE)

        # Create attributions: X1 -> A1, X2 -> A2
        Attribution = self.owned.constituentsQ().model._meta.apps.get_model('rsform', 'Attribution')
        Attribution.objects.create(container=x1, attribute=a1)
        Attribution.objects.create(container=x2, attribute=a2)

        # Substitute x1 with x2
        data = {
            'substitutions': [{
                'original': x1.pk,
                'substitution': x2.pk
            }]
        }
        self.executeOK(data, item=self.owned_id)

        # Fetch updated attributions
        attributions = Attribution.objects.filter(
            container__in=[x1.pk, x2.pk],
            attribute__in=[a1.pk, a2.pk]
        )
        self.assertEqual(len(attributions), 2)

        # Confirm the attribution with container originally x1 is now x2, and there are no duplicates
        containers = set()
        attributes = set()
        for attr in attributions:
            containers.add(attr.container_id)
            attributes.add(attr.attribute_id)
        self.assertIn(x2.pk, containers)
        self.assertIn(a1.pk, attributes)
        self.assertIn(a2.pk, attributes)


    @decl_endpoint('/api/rsforms/{item}/create-cst', method='post')
    def test_create_constituenta_data(self):
        data = {
            'alias': 'X3',
            'cst_type': CstType.BASE,
            'convention': '1',
            'term_raw': '2',
            'definition_formal': '3',
            'definition_raw': '4'
        }
        response = self.executeCreated(data, item=self.owned_id)
        self.assertEqual(response.data['new_cst']['alias'], 'X3')
        self.assertEqual(response.data['new_cst']['cst_type'], CstType.BASE)
        self.assertEqual(response.data['new_cst']['convention'], '1')
        self.assertEqual(response.data['new_cst']['term_raw'], '2')
        self.assertEqual(response.data['new_cst']['term_resolved'], '2')
        self.assertEqual(response.data['new_cst']['definition_formal'], '3')
        self.assertEqual(response.data['new_cst']['definition_raw'], '4')
        self.assertEqual(response.data['new_cst']['definition_resolved'], '4')


    @decl_endpoint('/api/rsforms/{item}/delete-multiple-cst', method='patch')
    def test_delete_constituenta(self):
        self.set_params(item=self.owned_id)

        data = {'items': [1337]}
        self.executeBadData(data, item=self.owned_id)

        x1 = self.owned.insert_last('X1')
        x2 = self.owned.insert_last('X2')

        data = {'items': [x1.pk]}
        response = self.executeOK(data)
        x2.refresh_from_db()
        self.owned.model.refresh_from_db()
        self.assertEqual(len(response.data['items']), 1)
        self.assertEqual(self.owned.constituentsQ().count(), 1)
        self.assertEqual(x2.alias, 'X2')
        self.assertEqual(x2.order, 0)

        x3 = self.unowned.insert_last('X1')
        data = {'items': [x3.pk]}
        self.executeBadData(data, item=self.owned_id)


    @decl_endpoint('/api/rsforms/{item}/move-cst', method='patch')
    def test_move_constituenta(self):
        self.set_params(item=self.owned_id)

        data = {'items': [1337], 'move_to': 0}
        self.executeBadData(data)

        x1 = self.owned.insert_last('X1')
        x2 = self.owned.insert_last('X2')

        data = {'items': [x2.pk], 'move_to': 0}
        response = self.executeOK(data)
        x1.refresh_from_db()
        x2.refresh_from_db()
        self.assertEqual(response.data['id'], self.owned_id)
        self.assertEqual(x1.order, 1)
        self.assertEqual(x2.order, 0)

        x3 = self.unowned.insert_last('X1')
        data = {'items': [x3.pk], 'move_to': 0}
        self.executeBadData(data)

        self.executeBadData({'items': [x2.pk], 'move_to': -1})
        self.executeBadData({'items': [x2.pk], 'move_to': 3})
        self.executeBadData({'items': [x2.pk], 'move_to': 2 ** 40})
        x2.refresh_from_db()
        self.assertEqual(x2.order, 0)


    def test_order_commands_recheck_revoked_editor_after_lookup(self):
        original = self.unowned.insert_last('X77')
        self.toggle_editor(self.unowned.model)
        admitted = LibraryItem.objects.get(pk=self.unowned_id)
        self.toggle_editor(admitted, False)
        with patch('apps.rsform.views.rsforms.RSFormViewSet.get_object', return_value=admitted):
            for action in ('restore-order', 'reset-aliases'):
                with self.subTest(action=action):
                    response = self.client.patch(
                        f'/api/rsforms/{self.unowned_id}/{action}',
                        headers={'X-Expected-Time-Update': admitted.time_update.isoformat()},
                    )
                    self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN, response.data)
        original.refresh_from_db()
        self.assertEqual(original.alias, 'X77')


    def test_order_commands_recheck_revision_after_lookup(self):
        original = self.owned.insert_last('X77')
        stale = LibraryItem.objects.get(pk=self.owned_id)
        client_revision = stale.time_update.isoformat()
        latest = stale.time_update + timedelta(seconds=1)
        LibraryItem.objects.filter(pk=self.owned_id).update(time_update=latest)
        # Simulate a source refresh committed between get_object and the write lock.
        with patch('apps.rsform.views.rsforms.RSFormViewSet.get_object', return_value=stale):
            for action in ('restore-order', 'reset-aliases'):
                with self.subTest(action=action):
                    response = self.client.patch(
                        f'/api/rsforms/{self.owned_id}/{action}',
                        headers={'X-Expected-Time-Update': client_revision},
                    )
                    self.assertEqual(response.status_code, status.HTTP_409_CONFLICT, response.data)
        original.refresh_from_db()
        self.owned.model.refresh_from_db()
        self.assertEqual(original.alias, 'X77')
        self.assertEqual(self.owned.model.time_update, latest)


    @decl_endpoint('/api/rsforms/{item}/reset-aliases', method='patch')
    def test_reset_aliases(self):
        self.set_params(item=self.owned_id)

        response = self.executeOK()
        self.assertEqual(response.data['id'], self.owned_id)

        x2 = self.owned.insert_last('X2')
        x1 = self.owned.insert_last('X1')
        d11 = self.owned.insert_last('D11')

        response = self.executeOK()
        x1.refresh_from_db()
        x2.refresh_from_db()
        d11.refresh_from_db()
        self.assertEqual(x2.order, 0)
        self.assertEqual(x2.alias, 'X1')
        self.assertEqual(x1.order, 1)
        self.assertEqual(x1.alias, 'X2')
        self.assertEqual(d11.order, 2)
        self.assertEqual(d11.alias, 'D1')

        self.executeOK()


    @decl_endpoint('/api/rsforms/{item}/load-trs', method='patch')
    def test_load_trs(self):
        self.set_params(item=self.owned_id)
        self.owned.model.title = 'Test11'
        self.owned.model.save()
        past = timezone.now() - timedelta(days=1)
        LibraryItem.objects.filter(pk=self.owned_id).update(time_update=past)
        self.owned.model.refresh_from_db()
        stale = self.owned.model.time_update.isoformat()
        x1 = self.owned.insert_last('X1')
        work_dir = os.path.dirname(os.path.abspath(__file__))
        with open(f'{work_dir}/data/sample-rsform.trs', 'rb') as file:
            data = {'file': file, 'load_metadata': False}
            response = self.client.patch(self.endpoint, data, format='multipart')
        self.owned.model.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.owned.model.title, 'Test11')
        self.assertEqual(len(response.data['items']), 25)
        self.assertEqual(self.owned.constituentsQ().count(), 25)
        self.assertFalse(Constituenta.objects.filter(pk=x1.pk).exists())
        self.owned.model.refresh_from_db()
        self.assertGreater(self.owned.model.time_update, past)
        loaded = response.data['items'][0]
        stale_edit = self.client.patch(
            f'/api/rsforms/{self.owned_id}/update-cst',
            data={'target': loaded['id'], 'item_data': {'convention': 'stale'}},
            format='json',
            headers={'X-Expected-Time-Update': stale}
        )
        self.assertEqual(stale_edit.status_code, status.HTTP_409_CONFLICT)


class TestInlineSynthesis(EndpointTester):
    ''' Testing Inline synthesis. '''


    @decl_endpoint('/api/rsforms/inline-synthesis', method='patch')
    def setUp(self):
        super().setUp()
        self.schema1 = RSForm.create(title='Test1', alias='T1', owner=self.user)
        self.schema2 = RSForm.create(title='Test2', alias='T2', owner=self.user)
        self.unowned = RSForm.create(title='Test3', alias='T3')


    def test_inline_synthesis_inputs(self):
        invalid_id = 1338
        data = {
            'receiver': self.unowned.model.pk,
            'source': self.schema1.model.pk,
            'items': [],
            'substitutions': []
        }
        self.executeForbidden(data)

        data['receiver'] = invalid_id
        self.executeBadData(data)

        data['receiver'] = self.schema1.model.pk
        data['source'] = invalid_id
        self.executeBadData(data)

        data['source'] = self.schema1.model.pk
        self.executeOK(data)

        data['items'] = [invalid_id]
        self.executeBadData(data)


    def test_inline_synthesis_rejects_oss_receiver(self):
        self.schema1.insert_last('X1')
        oss = OperationSchema.create(title='OSS', alias='O1', owner=self.user)
        data = {
            'receiver': oss.model.pk,
            'source': self.schema1.model.pk,
            'items': [],
            'substitutions': []
        }
        self.executeBadData(data)
        self.assertEqual(Constituenta.objects.filter(schema_id=oss.model.pk).count(), 0)

    def test_inline_synthesis_rejects_oss_source(self):
        before = self.schema1.constituentsQ().count()
        oss = OperationSchema.create(title='OSS', alias='O2', owner=self.user)
        data = {
            'receiver': self.schema1.model.pk,
            'source': oss.model.pk,
            'items': [],
            'substitutions': []
        }
        self.executeBadData(data)
        self.assertEqual(self.schema1.constituentsQ().count(), before)

    def test_inline_synthesis_hides_private_oss(self):
        oss = OperationSchema.create(title='OSS', alias='O3', owner=self.user2)
        oss.model.access_policy = AccessPolicy.PRIVATE
        oss.model.save()
        data = {
            'receiver': oss.model.pk,
            'source': self.schema1.model.pk,
            'items': [],
            'substitutions': []
        }
        self.executeForbidden(data)
        data = {
            'receiver': self.schema1.model.pk,
            'source': oss.model.pk,
            'items': [],
            'substitutions': []
        }
        self.executeForbidden(data)

    def test_inline_synthesis_requires_auth(self):
        data = {
            'receiver': self.schema1.model.pk,
            'source': self.schema2.model.pk,
            'items': [],
            'substitutions': []
        }
        self.logout()
        self.executeForbidden(data)

    def test_inline_synthesis_forbidden_without_source_read(self):
        private_source = RSForm.create(title='PrivSrc', alias='PS', owner=self.user2)
        private_source.model.access_policy = AccessPolicy.PRIVATE
        private_source.model.save()
        data = {
            'receiver': self.schema1.model.pk,
            'source': private_source.model.pk,
            'items': [],
            'substitutions': []
        }
        self.executeForbidden(data)


    def test_inline_synthesis(self):
        ks1_x1 = self.schema1.insert_last('X1', term_raw='KS1X1')  # -> delete
        ks1_x2 = self.schema1.insert_last('X2', term_raw='KS1X2')  # -> X2
        ks1_s1 = self.schema1.insert_last('S1', definition_formal='X2', term_raw='KS1S1')  # -> S1
        ks1_d1 = self.schema1.insert_last('D1', definition_formal=r'S1\X1\X2')  # -> D1
        ks2_x1 = self.schema2.insert_last('X1', term_raw='KS2X1')  # -> delete
        ks2_x2 = self.schema2.insert_last('X2', term_raw='KS2X2')  # -> X4
        ks2_s1 = self.schema2.insert_last('S1', definition_formal='X2×X2', term_raw='KS2S1')  # -> S2
        ks2_d1 = self.schema2.insert_last('D1', definition_formal=r'S1\X1\X2')  # -> D2
        ks2_a1 = self.schema2.insert_last('A1', definition_formal='1=1')  # -> not included in items

        data = {
            'receiver': self.schema1.model.pk,
            'source': self.schema2.model.pk,
            'items': [ks2_x1.pk, ks2_x2.pk, ks2_s1.pk, ks2_d1.pk],
            'substitutions': [
                {
                    'original': ks1_x1.pk,
                    'substitution': ks2_s1.pk
                },
                {
                    'original': ks2_x1.pk,
                    'substitution': ks1_s1.pk
                }
            ]
        }
        response = self.executeOK(data)
        result = {item['alias']: item for item in response.data['items']}
        self.assertEqual(len(result), 6)
        self.assertEqual(result['S1']['definition_formal'], 'X2')
        self.assertEqual(result['S2']['definition_formal'], 'X4×X4')
        self.assertEqual(result['D1']['definition_formal'], r'S1\S2\X2')
        self.assertEqual(result['D2']['definition_formal'], r'S2\S1\X4')

    def test_inline_synthesis_empty_items_means_all_with_substitutions(self):
        '''Empty items embeds the whole source; substitutions must still validate.'''
        ks1_x1 = self.schema1.insert_last('X1', term_raw='KS1X1')
        ks2_x1 = self.schema2.insert_last('X1', term_raw='KS2X1')
        ks2_x2 = self.schema2.insert_last('X2', term_raw='KS2X2')

        data = {
            'receiver': self.schema1.model.pk,
            'source': self.schema2.model.pk,
            'items': [],
            'substitutions': [
                {
                    'original': ks2_x1.pk,
                    'substitution': ks1_x1.pk
                }
            ]
        }
        response = self.executeOK(data)
        result = {item['alias']: item for item in response.data['items']}
        self.assertEqual(len(result), 2)
        self.assertEqual(result['X1']['term_raw'], 'KS1X1')
        self.assertEqual(result['X3']['term_raw'], 'KS2X2')
        self.assertNotIn(ks2_x1.pk, {item['id'] for item in response.data['items']})
        self.assertNotIn(ks2_x2.pk, {item['id'] for item in response.data['items']})

    def test_inline_synthesis_resolves_terms_without_missing_refs(self):
        '''Partial embed must not keep source term_resolved for absent entities.'''
        self.schema2.insert_last('X1', term_raw='элемент', term_resolved='элемент')
        source_d3 = self.schema2.insert_last(
            'D3',
            term_raw='простые множества',
            term_resolved='простые множества'
        )
        source_s1 = self.schema2.insert_last(
            'S1',
            definition_formal='ℬ(X1)',
            term_raw='@{D3|plur,nomn}',
            term_resolved='простые множества'
        )

        data = {
            'receiver': self.schema1.model.pk,
            'source': self.schema2.model.pk,
            'items': [source_s1.pk],
            'substitutions': []
        }
        response = self.executeOK(data)
        result = {item['alias']: item for item in response.data['items']}
        self.assertEqual(len(result), 1)
        self.assertEqual(result['S1']['term_raw'], '@{D3|plur,nomn}')
        self.assertNotEqual(result['S1']['term_resolved'], source_s1.term_resolved)
        self.assertIn('D3', result['S1']['term_resolved'])
        self.assertNotIn(source_d3.term_resolved, result['S1']['term_resolved'])
