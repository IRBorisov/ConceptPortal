''' Regression tests for changes propagated through relativization. '''
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
from threading import Event

from django.db import connection, connections, transaction
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase, skipUnlessDBFeature
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.request import Request
from rest_framework.test import APIClient

from apps.library.models import Editor, LibraryItem
from apps.library.services.clone import clone_oss
from apps.oss.models import (
    Inheritance, Operation, OperationSchema, OperationType, Relativization, RelativizationRow, Substitution,
)
from apps.rsform.models import Attribution, Constituenta, RSForm
from apps.rsform.mutations import update_constituenta
from apps.users.models import User
from shared import permissions
from shared.EndpointTester import EndpointTester


class TestRelativizationPropagation(EndpointTester):
    ''' Exercise the source mutations and the real calculator through the API. '''

    def setUp(self):
        super().setUp()
        self.oss = OperationSchema.create(alias='OSS', title='Operations', owner=self.user, location='test')
        self.source, self.source_operation = self._input('Source')
        self.other, self.other_operation = self._input('Other')
        self.base = self.source.insert_last('X1', term_raw='Vertices', convention='Vertices in the source.')
        self.other_base = self.other.insert_last('X1', term_raw='Other vertices')

    def test_create_with_parameters(self):
        self.source.model.refresh_from_db()
        url = f'/api/oss/{self.oss.model.pk}/create-relativization'
        data = {
            'source_operation': self.source_operation.pk,
            'source_time_update': self.source.model.time_update.isoformat(),
            'target': self.base.pk,
            'excluded': [],
            'locale': 'en',
            'context_name': 'context',
            'item_data': {'alias': 'Quick', 'title': 'Quick result', 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
        }
        response = self.client.post(url, data | {'edits': []}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
        response = self.client.post(url, data | {'source_time_update': '2026-01-01T00:00:00Z'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT, response.data)
        response = self.client.post(url, data | {'excluded': [self.base.pk]}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
        self.assertFalse(LibraryItem.objects.filter(alias='Quick').exists())

        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        operation = Operation.objects.get(pk=response.data['new_operation'])
        axis = operation.relativization.rows.get(role='axis')
        self.assertEqual(axis.text_overrides, [])
        self.assertEqual(axis.result.term_raw, f'Vertices ({data["context_name"]})')
        self.assertEqual(axis.origin_id, self.base.pk)
        detail = self.client.get(f'/api/rsforms/{operation.result_id}/details')
        self.assertIn(axis.result_id, detail.data['projected'])
        carrier = operation.relativization.rows.get(role='carrier')
        self.assertIn(carrier.result_id, detail.data['projected'])
        self.assertEqual(
            list(Inheritance.objects.filter(operation=operation).values_list('parent_id', 'child_id')),
            [(self.base.pk, axis.result_id)],
        )
        self.assertFalse(Inheritance.objects.filter(child_id=carrier.result_id).exists())

    def test_generated_axiom_is_protected_without_an_inheritance_link(self):
        structure = self.source.insert_last('S1', definition_formal='ℬ(X1)', term_raw='Edges')
        operation = self._relativize()
        axiom = self._row(operation, structure, 'uniqueness')
        self.assertFalse(Inheritance.objects.filter(child=axiom).exists())
        own = self._create_term(operation.result_id, 'D99', 'X1', axiom)
        url = f'/api/rsforms/{operation.result_id}'
        for endpoint, data in (
            ('delete-multiple-cst', {'items': [axiom.pk]}),
            ('delete-multiple-cst', {'items': [own.pk, axiom.pk]}),
            ('move-cst', {'items': [axiom.pk], 'move_to': 0}),
        ):
            with self.subTest(endpoint=endpoint, data=data):
                response = self.client.patch(f'{url}/{endpoint}', data, format='json')
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
                self.assertIn('managed by relativization', str(response.data))
                axiom.refresh_from_db()
                own.refresh_from_db()
        self.assertEqual(self._update(axiom, convention='Local note').status_code, status.HTTP_200_OK)
        self.assertEqual(self._delete(own).status_code, status.HTTP_200_OK)

    def test_recalculate_context_function_with_local_text(self):
        term = self.source.insert_last('D1', definition_formal='card(X1)', term_raw='Size')
        self.source.insert_last('A1', definition_formal='D1>0', term_raw='Positive size')
        operation = self._relativize()
        result = self._row(operation, term, 'family')
        self.assertEqual(result.definition_formal, '[c∈S1] card(c)')
        self.assertEqual(self._update(result, term_raw='Manual size').status_code, 200)
        self.assertEqual(self._update(term, convention='Count once.').status_code, 200)
        result.refresh_from_db()
        self.assertEqual(result.term_raw, 'Manual size')
        self.assertEqual(result.convention, 'Count once.')
        self._relativize(existing=operation)
        self.assertEqual(self._row(operation, term, 'family').pk, result.pk)

    @staticmethod
    def _detach_old_results():
        state = MigrationExecutor(connection).loader.project_state([('oss', '0018_detach_relativization_results')])
        migration = import_module('apps.oss.migrations.0018_detach_relativization_results')
        migration.detach_results(state.apps, connection.schema_editor())

    def test_upgrade_keeps_old_results_as_editable_inputs_with_downstream_synthesis(self):
        term = self.source.insert_last('D1', definition_formal='X1', term_raw='Members')
        operation = self._relativize()
        graph = self._row(operation, term, 'family')
        Constituenta.objects.filter(pk=graph.pk).update(
            alias='D1', cst_type='term', definition_formal='I{(c, v) | c:∈S1; v:=c}', term_raw='Custom graph',
        )
        graph.refresh_from_db()
        carrier = self._row(operation, self.base, 'carrier')
        replica = self.oss.create_replica(operation)
        structure = self.other.insert_last('S1', definition_formal='ℬ(ℬ(X1)×ℬ(X1))')
        dependent = self.other.insert_last('D1', definition_formal='Pr1(S1)')
        synthesis = self._synthesize('Use graph', operation, self.other_operation, [
            (self.other_base, carrier), (structure, graph),
        ])
        child = Inheritance.objects.get(operation=synthesis, parent=dependent).child
        before = list(Constituenta.objects.filter(schema_id=operation.result_id).order_by('pk').values())
        layout = OperationSchema.layoutQ(self.oss.model.pk).data
        self._detach_old_results()
        operation.refresh_from_db()
        self.assertEqual(operation.operation_type, OperationType.INPUT)
        self.assertEqual(before, list(Constituenta.objects.filter(schema_id=operation.result_id).order_by('pk').values()))
        self.assertEqual(layout, OperationSchema.layoutQ(self.oss.model.pk).data)
        self.assertFalse(operation.getQ_arguments().exists())
        self.assertFalse(operation.inheritances.exists())
        self.assertFalse(Relativization.objects.exists())
        self.assertFalse(RelativizationRow.objects.exists())
        self.assertTrue(operation.getQ_replicas().filter(replica=replica).exists())
        self.assertTrue(synthesis.getQ_arguments().filter(argument=operation).exists())
        self.assertTrue(synthesis.getQ_substitutions().filter(original=structure, substitution=graph).exists())
        self.assertEqual(Inheritance.objects.get(operation=synthesis, parent=dependent).child_id, child.pk)
        child.refresh_from_db()
        self.assertEqual(child.definition_formal, 'Pr1(D1)')
        details = self.client.get(f'/api/oss/{self.oss.model.pk}/details')
        node = next(item for item in details.data['operations'] if item['id'] == operation.pk)
        self.assertEqual(node['operation_type'], 'input')
        self.assertFalse(node['is_import'])
        self.assertEqual(self._update(term, term_raw='Changed source').status_code, 200)
        graph.refresh_from_db()
        self.assertEqual(graph.term_raw, 'Custom graph')
        self.assertEqual(self._update(graph, definition_formal='I{(c, v) | c:∈S1; v:=c∩c}').status_code, 200)
        new = self._relativize(item_data={'alias': 'New', 'title': 'New result', 'parent': None})
        self.assertEqual(self._row(new, term, 'family').definition_formal, '[c∈S1] c')

    def test_upgrade_detaches_every_result_in_a_chain(self):
        first = self._relativize()
        axis = self._row(first, self.base, 'axis')
        self.source = RSForm(first.result)
        second = self._relativize(
            axis, source_operation=first,
            item_data={'alias': 'Nested', 'title': 'Second projection', 'parent': None},
        )
        self._detach_old_results()
        for operation in (first, second):
            result_id = operation.result_id
            operation.refresh_from_db()
            self.assertEqual(operation.operation_type, OperationType.INPUT)
            self.assertEqual(operation.result_id, result_id)
            self.assertFalse(operation.getQ_arguments().exists())
            self.assertFalse(operation.inheritances.exists())
        self.assertFalse(RelativizationRow.objects.exists())

    def test_upgrade_checks_source_access_before_removing_links(self):
        operation = self._relativize()
        LibraryItem.objects.filter(pk=self.source.model.pk).update(access_policy='private')
        LibraryItem.objects.filter(pk=operation.result_id).update(access_policy='public')
        with self.assertRaisesRegex(RuntimeError, 'Check access'):
            self._detach_old_results()
        self.assertTrue(operation.getQ_arguments().exists())
        self.assertTrue(operation.inheritances.exists())
        self.assertTrue(Relativization.objects.filter(operation=operation).exists())

    def test_detached_result_and_downstream_keep_source_read_requirements(self):
        operation = self._relativize()
        downstream = self._synthesize('Next', operation, self.other_operation)
        source = self.source.model
        LibraryItem.objects.filter(pk__in=[source.pk, operation.result_id]).update(access_policy='protected')
        Editor.add(source.pk, self.user2.pk)
        Editor.add(operation.result_id, self.user2.pk)
        self._detach_old_results()
        ids = {operation.result_id, downstream.result_id}
        LibraryItem.objects.filter(pk__in=ids | {self.other.model.pk}).update(access_policy='public')

        def check_access(allowed):
            hidden = permissions.unreadable_derived_schema_ids(self.user2)
            for item in LibraryItem.objects.filter(pk__in=ids):
                self.assertEqual(permissions.can_read_library_item(self.user2, item), allowed)
                self.assertEqual(item.pk not in hidden, allowed)

        check_access(True)
        Editor.remove(source.pk, self.user2.pk)
        check_access(False)
        Editor.add(source.pk, self.user2.pk)
        check_access(True)
        LibraryItem.objects.filter(pk=source.pk).delete()
        check_access(False)

    def test_reconfiguration_preserves_reference_to_own_result_term(self):
        operation = self._relativize()
        axis = self._row(operation, self.base, 'axis')
        own = self._create_term(operation.result_id, 'D1', '{1}', axis, term_raw='Own')
        link = 'See @{D1|sing,nomn}'
        self.assertEqual(self._update(axis, definition_raw=link).status_code, 200)
        other = self._create_term(self.source.model.pk, 'D1', '{1}', self.base, term_raw='Projected')
        projected = self._row(operation, other, 'preserved')
        self.assertEqual(projected.alias, 'D2')
        self._relativize(existing=operation)
        axis.refresh_from_db()
        self.assertEqual(axis.definition_raw, link)
        self.assertEqual(axis.definition_resolved, 'See ' + own.term_raw)

    def test_manual_rename_keeps_empty_forms_across_refreshes(self):
        common = self.source.insert_last('X2', term_raw='Vertices', term_forms=[{'text': 'Of vertices', 'tags': 'gent'}])
        operation = self._relativize(excluded=[common])
        result = self._row(operation, common, 'preserved')
        self.assertEqual(result.term_forms, common.term_forms)
        self.assertEqual(self._update(result, term_raw='People').status_code, 200)
        for change in ({'convention': 'Updated'}, {'term_raw': 'Points'}, {'term_raw': 'Nodes'}):
            self.assertEqual(self._update(common, **change).status_code, 200)
            result.refresh_from_db()
            self.assertEqual(result.term_raw, 'People')
            self.assertEqual(result.term_forms, [])
        self._relativize(excluded=[common], existing=operation)
        result.refresh_from_db()
        self.assertEqual(result.term_raw, 'People')
        self.assertEqual(result.term_forms, [])

    def _input(self, alias, oss=None, schema=None):
        oss = oss or self.oss
        schema = schema or RSForm.create(alias=alias, title=alias, owner=self.user, location='test')
        operation = oss.create_operation(alias=alias, operation_type=OperationType.INPUT, result=schema.model)
        return schema, operation

    def _relativize(self, target=None, excluded=None, existing=None, source_operation=None, **details):
        self.source.model.refresh_from_db()
        params = {
            'source_operation': (source_operation or self.source_operation).pk,
            'source_time_update': self.source.model.time_update.isoformat(),
            'target': (target or self.base).pk,
            'excluded': [item.pk for item in excluded or []],
            'locale': 'en',
            'context_name': 'context',
        }
        if existing:
            params['existing_operation'] = existing.pk
        response = self.client.post(f'/api/oss/{self.oss.model.pk}/create-relativization', params | {
            'item_data': {'alias': 'Relative', 'title': 'Relative', 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
            **details,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return Operation.objects.get(pk=response.data['new_operation'])

    def _synthesize(self, alias, left, right, substitutions=(), oss=None):
        oss = oss or self.oss
        response = self.client.post(f'/api/oss/{oss.model.pk}/create-synthesis', {
            'item_data': {'alias': alias, 'title': alias, 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
            'arguments': [left.pk, right.pk],
            'substitutions': [{'original': original.pk, 'substitution': replacement.pk}
                              for original, replacement in substitutions],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return Operation.objects.get(pk=response.data['new_operation'])

    def _update(self, item, **data):
        return self.client.patch(f'/api/rsforms/{item.schema_id}/update-cst', {
            'target': item.pk, 'item_data': data,
        }, format='json')

    def _delete(self, item):
        return self.client.patch(f'/api/rsforms/{item.schema_id}/delete-multiple-cst', {
            'items': [item.pk],
        }, format='json')

    def _substitute(self, original, replacement):
        return self.client.patch(f'/api/rsforms/{original.schema_id}/substitute', {
            'substitutions': [{'original': original.pk, 'substitution': replacement.pk}],
        }, format='json')

    def _create_term(self, schema_id, alias, definition, after, **texts):
        response = self.client.post(f'/api/rsforms/{schema_id}/create-cst', {
            'alias': alias, 'cst_type': 'term', 'term_raw': alias,
            'definition_formal': definition, 'insert_after': after.pk, **texts,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return Constituenta.objects.get(pk=response.data['new_cst']['id'])

    def _row(self, operation, origin, role):
        operation.refresh_from_db()
        return operation.relativization.rows.get(origin=origin, role=role).result

    def _assert_rejected(self, action, error_key, operations):
        schema_ids = [op.result_id for op in operations]
        operation_ids = [op.pk for op in operations]

        def state():
            return {
                'revisions': list(LibraryItem.objects.filter(pk__in=schema_ids).order_by('pk')
                                  .values_list('pk', 'time_update')),
                'projections': list(Relativization.objects.filter(operation_id__in=operation_ids).order_by('pk')
                                    .values_list('pk', 'parameters', 'attribution')),
                'projection_rows': list(RelativizationRow.objects.filter(
                    relativization__operation_id__in=operation_ids,
                ).order_by('pk').values_list('pk', 'origin_id', 'result_id', 'role', 'text_overrides')),
                'constituents': list(Constituenta.objects.filter(schema_id__in=schema_ids).order_by('pk').values_list(
                    'pk', 'alias', 'cst_type', 'definition_formal', 'typification_manual', 'value_is_property',
                )),
                'inheritances': list(Inheritance.objects.filter(operation_id__in=operation_ids).order_by('pk')
                                     .values_list('pk', 'parent_id', 'child_id')),
                'substitutions': list(Substitution.objects.filter(operation_id__in=operation_ids).order_by('pk')
                                      .values_list('pk', 'original_id', 'substitution_id')),
            }

        before = state()
        response = action()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
        self.assertIn(error_key, response.data)
        self.assertEqual(state(), before)

    def test_unresolved_focus_recovers_without_losing_synthesis_links(self):
        bound = self.source.insert_last('S5', definition_formal='ℬ(X1)')
        focus = self.source.insert_last('S4', definition_formal='ℬ(X1×S5)')
        term = self.source.insert_last('D1', definition_formal='Pr1(S4)')
        op = self._relativize(focus, excluded=[self.base])
        axis = self._row(op, focus, 'axis')
        family = self._row(op, term, 'family')
        relation = self._row(op, bound, 'relation')
        rule = self._row(op, focus, 'domain')
        self.assertEqual(self._update(rule, definition_raw='Local rule').status_code, status.HTTP_200_OK)
        other = self.other.insert_last('S1', definition_formal='ℬ(X1)')
        downstream = self._synthesize('Next', op, self.other_operation, [(other, relation)])
        link = downstream.getQ_substitutions().get()
        inherited = Inheritance.objects.get(operation=downstream, parent=axis).child
        own = self._create_term(op.result_id, 'D99', f'{family.alias}[debool({axis.alias})]', family)

        def snapshot():
            return list(Constituenta.objects.filter(schema_id__in=[op.result_id, downstream.result_id])
                        .order_by('pk').values_list('pk', 'alias', 'definition_formal', 'definition_raw'))

        before = snapshot()
        for definition in ('ℬ(S4×S5)', 'X1∪', ''):
            with self.subTest(definition=definition):
                response = self._update(focus, definition_formal=definition)
                self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
                for item in (axis, inherited):
                    item.refresh_from_db()
                    self.assertEqual(item.definition_formal, 'DEL')
                self.assertEqual(self._row(op, term, 'family').pk, family.pk)
                if definition == 'X1∪':
                    self._relativize(focus, excluded=[self.base], existing=op)
                self.assertEqual(downstream.getQ_substitutions().get().pk, link.pk)
                self.assertEqual(Constituenta.objects.get(pk=own.pk).definition_formal, own.definition_formal)
                self.assertEqual(self._row(op, focus, 'domain').definition_raw, 'Local rule')
                response = self._update(focus, definition_formal='ℬ(X1×S5)')
                self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
                self.assertEqual(snapshot(), before)

    def test_create_and_reconfigure_with_incomplete_focus(self):
        focus = self.source.insert_last('S4', definition_formal='ℬ(S4×X1)')
        op = self._relativize(focus)
        axis = self._row(op, focus, 'axis')
        self.assertEqual(axis.definition_formal, 'DEL')
        updated = self._relativize(focus, excluded=[self.base], existing=op)
        self.assertEqual(self._row(updated, focus, 'axis').pk, axis.pk)
        self.assertEqual(self._update(focus, definition_formal='ℬ(X1)').status_code, status.HTTP_200_OK)
        axis.refresh_from_db()
        shared = self._row(updated, self.base, 'preserved')
        self.assertEqual(axis.definition_formal, f'ℬℬ({shared.alias})')

    def test_previous_untyped_structure_becomes_a_relation_in_place(self):
        structure = self.source.insert_last('S1', definition_formal='ℬ(S1)')
        op = self._relativize()
        relation = self._row(op, structure, 'relation')
        # Simulate the provenance stored by the previous calculator.
        RelativizationRow.objects.filter(result=relation).update(role='preserved')
        self.assertEqual(self._update(structure, definition_formal='ℬ(X1)').status_code, status.HTTP_200_OK)
        self.assertEqual(self._row(op, structure, 'relation').pk, relation.pk)

    def test_reject_target_deletion_and_retyping(self):
        target = self.source.insert_last(
            'S1', definition_formal='X1', term_raw='Selected vertices', convention='A set of vertices.',
        )
        new_target = self.source.insert_last(
            'S2', definition_formal='X1', term_raw='Other selection', convention='Another set of vertices.',
        )
        self.source.insert_last('D1', definition_formal='S1')
        relativization = self._relativize(target)
        self.assertEqual(self._row(relativization, target, 'axis').definition_formal, '\u212c(X1)')
        replacement = self.other.insert_last('S1', definition_formal='X1')
        direct = self._synthesize('Direct', self.source_operation, self.other_operation, [(target, replacement)])
        downstream = self._synthesize('Downstream', relativization, self.other_operation)
        operations = [self.source_operation, direct, relativization, downstream]
        for change, action in (
            ('delete', lambda: self._delete(target)),
            ('substitute', lambda: self._substitute(target, new_target)),
            ('change type', lambda: self._update(target, cst_type='term')),
        ):
            with self.subTest(change=change):
                self._assert_rejected(action, 'target', operations)

    def test_reject_new_error_in_a_transformed_expression(self):
        self.source.insert_last('X2', term_raw='Edges', convention='Edges in the source.')
        term = self.source.insert_last('D1', definition_formal='X2')
        self.source.insert_last('D2', definition_formal='D1\u222aX2')
        relativization = self._relativize()
        direct = self._synthesize('Direct', self.source_operation, self.other_operation)
        downstream = self._synthesize('Downstream', relativization, self.other_operation)
        self._assert_rejected(
            lambda: self._update(term, definition_formal='X1', typification_manual='\u212c(X2)'),
            'projection',
            [self.source_operation, direct, relativization, downstream],
        )

    def test_remove_deleted_constituent_from_exclusions(self):
        excluded = self.source.insert_last('X2', term_raw='Excluded vertices')
        relativization = self._relativize(excluded=[excluded])
        preserved = self._row(relativization, excluded, 'preserved')
        self.assertEqual(relativization.relativization.parameters['excluded'], [excluded.pk])

        response = self._delete(excluded)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        relativization.refresh_from_db()
        self.assertEqual(relativization.relativization.parameters['excluded'], [])
        self.assertFalse(Constituenta.objects.filter(pk=preserved.pk).exists())

    def test_library_delete_rolls_back_when_synthesis_loses_relativization_target(self):
        removed_schema_id = self.source.model.pk
        synthesis = self._synthesize('Synthesis', self.source_operation, self.other_operation)
        target = Inheritance.objects.get(operation=synthesis, parent=self.base).child
        self.source = RSForm(synthesis.result)
        relativization = self._relativize(target, source_operation=synthesis)

        self._assert_rejected(
            lambda: self.client.delete(f'/api/library/{removed_schema_id}'),
            'target', [self.source_operation, synthesis, relativization],
        )
        self.assertTrue(LibraryItem.objects.filter(pk=removed_schema_id).exists())

    def test_synthesis_identification_refreshes_relativization_and_protects_its_target(self):
        synthesis = self._synthesize('Synthesis', self.source_operation, self.other_operation)
        target = Inheritance.objects.get(operation=synthesis, parent=self.base).child
        excluded = Inheritance.objects.get(operation=synthesis, parent=self.other_base).child
        self.source = RSForm(synthesis.result)
        relativization = self._relativize(target, excluded=[excluded], source_operation=synthesis)
        url = f'/api/oss/{self.oss.model.pk}/update-operation'
        payload = {
            'target': synthesis.pk,
            'item_data': {},
            'arguments': [self.source_operation.pk, self.other_operation.pk],
        }

        self._assert_rejected(
            lambda: self.client.patch(url, payload | {
                'substitutions': [{'original': self.base.pk, 'substitution': self.other_base.pk}],
            }, format='json'),
            'target', [self.source_operation, self.other_operation, synthesis, relativization],
        )

        revision = self.source.model.time_update
        response = self.client.patch(url, payload | {
            'substitutions': [{'original': self.other_base.pk, 'substitution': self.base.pk}],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.source.model.refresh_from_db()
        self.assertGreater(self.source.model.time_update, revision)
        relativization.refresh_from_db()
        self.assertEqual(relativization.relativization.parameters['excluded'], [])
        self.assertEqual(relativization.relativization.parameters['target'], target.pk)

    def test_context_predicate_is_a_managed_artifact_with_stable_identity(self):
        condition = self.source.insert_last('A1', definition_formal='X1≠∅')
        self.source.insert_last('T1', definition_formal='¬A1')
        relativization = self._relativize()
        predicate = self._row(relativization, condition, 'predicate')
        inherited = self._row(relativization, condition, 'condition')
        self.assertEqual(
            list(Inheritance.objects.filter(operation=relativization, parent=condition)
                 .values_list('child_id', flat=True)),
            [inherited.pk],
        )

        response = self._update(condition, definition_formal='X1=∅')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        refreshed = self._row(relativization, condition, 'predicate')
        self.assertEqual(refreshed.pk, predicate.pk)
        self.assertTrue(refreshed.definition_formal.endswith('=∅'), refreshed.definition_formal)

    def test_library_delete_refreshes_indirect_relativization(self):
        removed_schema_id = self.other.model.pk
        synthesis = self._synthesize('Synthesis', self.source_operation, self.other_operation)
        target = Inheritance.objects.get(operation=synthesis, parent=self.base).child
        excluded = Inheritance.objects.get(operation=synthesis, parent=self.other_base).child
        self.source = RSForm(synthesis.result)
        relativization = self._relativize(target, excluded=[excluded], source_operation=synthesis)
        preserved = self._row(relativization, excluded, 'preserved')

        response = self.client.delete(f'/api/library/{removed_schema_id}')
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT, response.data)
        relativization.refresh_from_db()
        self.assertEqual(relativization.relativization.parameters['excluded'], [])
        self.assertFalse(Constituenta.objects.filter(pk=preserved.pk).exists())

    def test_reconfiguration_requires_edit_access_to_the_existing_result(self):
        relativization = self._relativize()
        Editor.add(self.oss.model.pk, self.user2.pk)
        self.login2()
        url = f'/api/oss/{self.oss.model.pk}'
        data = {
            'source_operation': self.source_operation.pk,
            'source_time_update': self.source.model.time_update.isoformat(),
            'existing_operation': relativization.pk,
            'target': self.base.pk,
            'excluded': [],
            'locale': 'en',
            'context_name': 'context',
        }
        denied = self.client.post(f'{url}/create-relativization', data | {
            'item_data': {'title': 'Relative', 'alias': 'Relative', 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
        }, format='json')
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN, denied.data)

    def test_managed_crucial_flag_is_changed_through_the_source(self):
        relativization = self._relativize()
        generated = self._row(relativization, self.base, 'carrier')
        self.assertFalse(generated.crucial)

        bulk_url = f'/api/rsforms/{relativization.result_id}/update-crucial'
        bulk_edit = self.client.patch(bulk_url, {'target': [generated.pk], 'value': True}, format='json')
        self.assertEqual(bulk_edit.status_code, status.HTTP_400_BAD_REQUEST, bulk_edit.data)
        single_edit = self._update(generated, crucial=True)
        self.assertEqual(single_edit.status_code, status.HTTP_400_BAD_REQUEST, single_edit.data)
        generated.refresh_from_db()
        self.assertFalse(generated.crucial)

        source_url = f'/api/rsforms/{self.source.model.pk}/update-crucial'
        source_edit = self.client.patch(source_url, {'target': [self.base.pk], 'value': True}, format='json')
        self.assertEqual(source_edit.status_code, status.HTTP_200_OK, source_edit.data)
        generated.refresh_from_db()
        self.assertTrue(generated.crucial)
        unchanged = self.client.patch(bulk_url, {'target': [generated.pk], 'value': True}, format='json')
        self.assertEqual(unchanged.status_code, status.HTTP_200_OK, unchanged.data)

    def test_managed_definition_guard_compares_to_the_current_row(self):
        term = self.source.insert_last('D1', definition_formal='X1')
        relativization = self._relativize()
        stale = self._row(relativization, term, 'family')
        response = self._update(term, definition_formal='X1∪X1')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        current = self._row(relativization, term, 'family')
        self.assertEqual(current.pk, stale.pk)
        self.assertNotEqual(current.definition_formal, stale.definition_formal)
        current_formula = current.definition_formal

        request = Request(self.factory.patch('/'))
        request.user = self.user
        result = relativization.result
        assert result is not None
        with self.assertRaisesMessage(ValidationError, 'Edit managed definitions and types'):
            update_constituenta(result, stale, {'definition_formal': stale.definition_formal}, request)

        convention = 'A local convention.'
        response = self._update(current, definition_formal=current_formula, convention=convention)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        current.refresh_from_db()
        self.assertEqual(current.definition_formal, current_formula)
        self.assertEqual(current.convention, convention)

    def test_propagation_and_reconfiguration_preserve_edited_term_forms(self):
        edges = self.source.insert_last('S1', definition_formal='\u212c(X1\u00d7X1)', term_raw='Edges')
        operation = self._relativize()
        axis = self._row(operation, self.base, 'axis')
        forms = [{'text': 'Contexts', 'tags': 'plur'}]
        response = self._update(axis, term_forms=forms)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self._relativize(existing=operation, context_name='Graphs')
        axis.refresh_from_db()
        self.assertEqual(axis.term_raw, 'Vertices (Graphs)')
        self.assertEqual(axis.term_forms, [])

        response = self._update(axis, term_raw='Local context', term_forms=forms, definition_raw='')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        response = self._update(self.base, term_raw='Source vertices', convention='Updated source.')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        axis.refresh_from_db()
        self.assertEqual(axis.term_raw, 'Local context')
        self.assertEqual(axis.term_forms, forms)

        self._relativize(existing=operation, context_name='Networks')
        successor = self._row(operation, self.base, 'axis')
        self.assertEqual(successor.pk, axis.pk)
        self.assertEqual(successor.term_raw, 'Local context')
        self.assertEqual(successor.term_forms, forms)
        self.assertEqual(self._row(operation, edges, 'relation').term_raw, 'Edges (context “Networks”)')
        self.assertIn('context “Networks”', successor.convention)
        self.assertIn('Updated source.', successor.convention)
        self.assertEqual(Inheritance.objects.get(operation=operation, parent=self.base).child_id, axis.pk)

    def test_property_axis_does_not_require_enumerating_a_computed_graph(self):
        target = self.source.insert_last(
            'S1', definition_formal='\u212c(X1)', term_raw='Contexts', convention='Sets of vertices.',
        )
        self.source.insert_last('D1', definition_formal='X1')
        relativization = self._relativize(target)
        response = self._update(target, value_is_property=True)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(relativization.relativization.rows.filter(role='family').exists())

    def test_add_edit_and_remove_a_function_in_another_oss(self):
        relativization = self._relativize()
        external_oss = OperationSchema.create(alias='External', title='External', owner=self.user, location='test')
        _, imported = self._input('Imported', external_oss, RSForm(relativization.result))
        _, external_argument = self._input('Independent', external_oss)
        external = self._synthesize('Synthesis', imported, external_argument, oss=external_oss)
        term = self._create_term(
            self.source.model.pk, 'D1', 'X1', self.base,
            term_raw='Additional set', definition_raw='The additional set.',
        )
        function = self._row(relativization, term, 'family')
        self.assertTrue(function.definition_formal.startswith('[c∈'))
        inherited = Inheritance.objects.get(operation=external, parent=function).child
        self.assertTrue(function.term_resolved)
        self.assertEqual(function.definition_resolved, 'The additional set.')
        self.assertEqual(inherited.term_resolved, function.term_resolved)
        self.assertEqual(inherited.definition_resolved, function.definition_resolved)
        own = self._create_term(relativization.result_id, 'D99', function.alias, function)
        dependent = self._create_term(self.source.model.pk, 'D2', term.alias, term)
        self.assertFalse(relativization.relativization.rows.filter(role='accessor').exists())
        projected_dependent = self._row(relativization, dependent, 'family')
        self.assertIn(f'{function.alias}[', projected_dependent.definition_formal)

        response = self._update(dependent, definition_formal='X1')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self._row(relativization, dependent, 'family').pk, projected_dependent.pk)

        response = self._update(term, definition_formal='X1\u222a')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self._row(relativization, term, 'preserved').pk, function.pk)
        self.assertTrue(
            Inheritance.objects.get(operation=external, parent=function).child.definition_formal.endswith('\u222a')
        )
        response = self._update(term, definition_formal='X1')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self._row(relativization, term, 'family').pk, function.pk)

        response = self._delete(term)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertFalse(Constituenta.objects.filter(pk=function.pk).exists())
        own.refresh_from_db()
        self.assertEqual(own.definition_formal, 'DEL')
        self.assertEqual(Inheritance.objects.get(operation=external, parent=own).child.definition_formal, 'DEL')

    def test_disappearing_projection_on_both_sides_of_substitution(self):
        participant = self.source.insert_last(
            'X2', term_raw='Participants', convention='Participants in the source.',
        )
        original = self.other.insert_last(
            'S1', definition_formal='X1', term_raw='Other role', convention='A set of other vertices.',
        )
        return_to_original = self.other.insert_last('D1', definition_formal=original.alias)
        relativization = self._relativize()
        relation = self._row(relativization, participant, 'relation')
        first = self._synthesize('Original', relativization, self.other_operation, [(relation, original)])
        second = self._synthesize('Replacement', relativization, self.other_operation, [(original, relation)])
        kept = Inheritance.objects.get(operation=first, parent=original).child
        removed = Inheritance.objects.get(operation=second, parent=relation).child
        first_own = self._create_term(first.result_id, 'D99', kept.alias, kept)
        second_own = self._create_term(second.result_id, 'D99', removed.alias, removed)

        updated = self._relativize(excluded=[participant], existing=relativization)
        self.assertEqual(updated.result_id, relativization.result_id)
        self.assertFalse(Constituenta.objects.filter(pk__in=[relation.pk, removed.pk]).exists())
        self.assertFalse(first.getQ_substitutions().exists())
        self.assertFalse(second.getQ_substitutions().exists())
        first_own.refresh_from_db()
        second_own.refresh_from_db()
        self.assertEqual(first_own.definition_formal, kept.alias)
        self.assertEqual(second_own.definition_formal, 'DEL')
        restored = Inheritance.objects.get(operation=second, parent=original).child
        self.assertEqual(
            Inheritance.objects.get(operation=second, parent=return_to_original).child.definition_formal,
            restored.alias,
        )

    def _ordered_ids(self, operation):
        rows = Constituenta.objects.filter(schema_id=operation.result_id).order_by('order')
        positions = list(rows.values_list('order', 'pk'))
        self.assertEqual([order for order, _ in positions], list(range(len(positions))))
        return [pk for _, pk in positions]

    def test_changing_a_term_to_a_function_cannot_break_an_editors_formula(self):
        term = self.source.insert_last('D1', definition_formal='1')
        operation = self._relativize()
        projected = self._row(operation, term, 'preserved')
        own = self._create_term(operation.result_id, 'D99', f'{projected.alias}+1', projected)
        self._assert_rejected(
            lambda: self._update(term, definition_formal='card(X1)'), 'projection',
            [self.source_operation, operation],
        )
        self.assertEqual(self._update(own, definition_formal='1').status_code, 200)
        self.assertEqual(self._update(term, definition_formal='card(X1)').status_code, 200)
        function = self._row(operation, term, 'family')
        self.assertEqual(function.pk, projected.pk)
        axis = self._row(operation, self.base, 'axis')
        call = f'{function.alias}[debool({axis.alias})]+1'
        self.assertEqual(self._update(own, definition_formal=call).status_code, 200)
        self._assert_rejected(
            lambda: self._update(term, definition_formal='1'), 'projection', [self.source_operation, operation],
        )

    def test_append_blank_then_edit_and_delete_preserves_result_order(self):
        self.source.insert_last('X2')
        first = self.source.insert_last('D1', definition_formal='X1')
        last = self.source.insert_last('D2', definition_formal='X1')
        operation = self._relativize()
        family = self._row(operation, first, 'family')
        anchor = self._row(operation, last, 'family')
        self._create_term(operation.result_id, 'D99', f'{family.alias}[X1]', family)
        initial = self._ordered_ids(operation)
        term = self._create_term(self.source.model.pk, 'D3', '', last)
        projected = self._row(operation, term, 'preserved')
        expected = initial.copy()
        expected.insert(initial.index(anchor.pk) + 1, projected.pk)
        self.assertEqual(self._ordered_ids(operation), expected)

        for data in ({'term_raw': 'New name'}, {'definition_formal': '1'}, {'definition_formal': 'X1'}):
            response = self._update(term, **data)
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
            self.assertEqual(self._ordered_ids(operation), expected)
        self.assertEqual(self._row(operation, term, 'family').pk, projected.pk)
        response = self._delete(term)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self._ordered_ids(operation), initial)

    def test_batch_insert_follows_source_predecessor_before_own_row(self):
        first = self.source.insert_last('D1', definition_formal='X1')
        self.source.insert_last('D2', definition_formal='X1')
        operation = self._relativize()
        anchor = self._row(operation, first, 'family')
        own = self._create_term(operation.result_id, 'D99', 'X1', anchor)
        initial = self._ordered_ids(operation)
        response = self.client.post(f'/api/rsforms/{self.source.model.pk}/create-multiple-cst', {
            'insert_after': first.pk,
            'items': [
                {'alias': 'D3', 'cst_type': 'term', 'definition_formal': 'X1'},
                {'alias': 'D4', 'cst_type': 'term', 'definition_formal': '1'},
            ],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        inserted = [Inheritance.objects.get(operation=operation, parent_id=row['id']).child_id
                    for row in response.data['cst_list']]
        index = initial.index(own.pk)
        self.assertEqual(self._ordered_ids(operation), initial[:index] + inserted + initial[index:])

    def test_first_accessor_and_family_follow_relation_not_copied_base(self):
        second = self.source.insert_last('X2')
        operation = self._relativize()
        relation = self._row(operation, second, 'relation')
        own = self._create_term(operation.result_id, 'D99', 'X1', relation)
        initial = self._ordered_ids(operation)
        term = self._create_term(self.source.model.pk, 'D1', 'X2', second)
        family = self._row(operation, term, 'family')
        accessor = self._row(operation, None, 'accessor')
        index = initial.index(own.pk)
        self.assertEqual(self._ordered_ids(operation), initial[:index] + [accessor.pk, family.pk] + initial[index:])
        response = self._delete(term)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self._ordered_ids(operation), initial)

    def test_changed_dependency_moves_family_and_own_dependent_after_supplier(self):
        first = self.source.insert_last('D1', definition_formal='X1')
        second = self.source.insert_last('D2', definition_formal='X1')
        operation = self._relativize()
        family = self._row(operation, first, 'family')
        supplier = self._row(operation, second, 'family')
        own = self._create_term(operation.result_id, 'D99', f'{family.alias}[X1]', family)
        response = self._update(first, definition_formal='D2')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        ids = self._ordered_ids(operation)
        self.assertLess(ids.index(supplier.pk), ids.index(family.pk))
        self.assertLess(ids.index(family.pk), ids.index(own.pk))
        response = self._update(first, definition_formal='X1')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self._ordered_ids(operation), ids)

    def test_synthesis_remaps_convention_before_final_numbering(self):
        self.assertEqual(self._update(self.base, alias='X2').status_code, status.HTTP_200_OK)
        self.assertEqual(self._update(self.other_base, alias='X2', convention='See @{X2|nomn}').status_code,
                         status.HTTP_200_OK)
        operation = self._synthesize('Merged', self.source_operation, self.other_operation)
        copied = Inheritance.objects.get(operation=operation, parent=self.other_base).child
        self.assertEqual(copied.alias, 'X2')
        self.assertEqual(copied.convention, 'See @{X2|nomn}')

    def test_undo_substitution_restores_convention_only_reference(self):
        note = self.source.insert_last('N1', convention='See @{X1|nomn}')
        operation = self._synthesize('Merged', self.source_operation, self.other_operation,
                                     [(self.base, self.other_base)])
        copied = Inheritance.objects.get(operation=operation, parent=note).child
        replacement = Inheritance.objects.get(operation=operation, parent=self.other_base).child
        self.assertEqual(copied.convention, f'See @{{{replacement.alias}|nomn}}')
        response = self.client.patch(f'/api/oss/{self.oss.model.pk}/update-operation', {
            'target': operation.pk, 'item_data': {'alias': 'Merged', 'title': 'Merged', 'description': ''},
            'arguments': [self.source_operation.pk, self.other_operation.pk], 'substitutions': [], 'layout': [],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        restored = Inheritance.objects.get(operation=operation, parent=self.base).child
        copied.refresh_from_db()
        self.assertNotEqual(restored.alias, replacement.alias)
        self.assertEqual(copied.convention, f'See @{{{restored.alias}|nomn}}')

    def test_tokenless_rename_rechecks_availability_after_another_rename(self):
        first = self.source.insert_last('D1', definition_formal='X1')
        second = self.source.insert_last('D2', definition_formal='X1')
        operation = self._relativize()
        winner = self._row(operation, first, 'family')
        stale = self._row(operation, second, 'family')
        original = stale.alias
        request = Request(self.factory.patch('/'))
        request.user = self.user
        self.assertEqual(self._update(winner, alias='F77').status_code, status.HTTP_200_OK)
        with self.assertRaises(ValidationError):
            update_constituenta(operation.result, stale, {'alias': 'F77'}, request)
        stale.refresh_from_db()
        self.assertEqual(stale.alias, original)

    def test_tokenless_rename_rechecks_type_after_projection_refresh(self):
        term = self.source.insert_last('D1', definition_formal='X1')
        operation = self._relativize()
        stale = self._row(operation, term, 'family')
        request = Request(self.factory.patch('/'))
        request.user = self.user
        self.assertEqual(self._update(term, definition_formal='1').status_code, status.HTTP_200_OK)
        current = self._row(operation, term, 'preserved')
        self.assertEqual(current.pk, stale.pk)
        self.assertNotEqual(current.cst_type, stale.cst_type)
        with self.assertRaises(ValidationError):
            update_constituenta(operation.result, stale, {'alias': 'F77'}, request)
        stale.refresh_from_db()
        self.assertEqual(stale.alias, current.alias)

    def test_rename_projected_function_preserves_local_links_and_type(self):
        term = self.source.insert_last('D1', definition_formal='X1')
        operation = self._relativize()
        family = self._row(operation, term, 'family')
        axis = self._row(operation, self.base, 'axis')
        own = self._create_term(operation.result_id, 'D99', f'{family.alias}[debool({axis.alias})]', family,
                                convention=f'Local @{{{family.alias}|nomn}}')
        response = self._update(family, alias='F77', cst_type=family.cst_type)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self._update(family, alias='D77', cst_type='term').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._update(family, alias='D77').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._update(term, term_raw='Changed').status_code, status.HTTP_200_OK)
        refreshed = self._row(operation, term, 'family')
        self.assertEqual((refreshed.pk, refreshed.alias), (family.pk, 'F77'))
        own.refresh_from_db()
        self.assertEqual(own.definition_formal, f'F77[debool({axis.alias})]')
        self.assertEqual(own.convention, 'Local @{F77|nomn}')
        term.refresh_from_db()
        self.assertEqual(term.alias, 'D1')

    def test_restore_order_checks_result_revision_after_source_edit(self):
        operation = self._relativize()
        url = f'/api/rsforms/{operation.result_id}'
        source_url = f'/api/rsforms/{self.source.model.pk}/details'

        def restore(revision):
            return self.client.patch(f'{url}/restore-order', HTTP_X_EXPECTED_TIME_UPDATE=revision)

        opened = self.client.get(f'{url}/details').data
        self.client.get(source_url)
        first = restore(opened['time_update'])
        self.assertEqual(first.status_code, status.HTTP_200_OK, first.data)
        changed = self._update(self.base, term_raw='New vertices')
        self.assertEqual(changed.status_code, status.HTTP_200_OK, changed.data)
        self.assertIn(operation.result_id, {link['child_source'] for link in changed.data['inheritance']})
        self.assertEqual(restore(first.data['time_update']).status_code, status.HTTP_409_CONFLICT)
        fresh = self.client.get(f'{url}/details').data
        retry = restore(fresh['time_update'])
        self.assertEqual(retry.status_code, status.HTTP_200_OK, retry.data)
        reset = self.client.patch(f'{url}/reset-aliases', HTTP_X_EXPECTED_TIME_UPDATE=retry.data['time_update'])
        self.assertEqual(reset.status_code, status.HTTP_200_OK, reset.data)

    def test_reset_aliases_keeps_projection_links_and_local_references_after_refresh(self):
        source_term = self.source.insert_last('D1', definition_formal='X1')
        dependent = self.source.insert_last('D2', definition_formal='D1')
        operation = self._relativize()
        axis = self._row(operation, self.base, 'axis')
        family = self._row(operation, source_term, 'family')
        reference = self._row(operation, dependent, 'family')
        local_function = self._create_term(
            operation.result_id, 'F99', family.definition_formal, axis, cst_type=family.cst_type,
        )
        own = self._create_term(
            operation.result_id, 'D99', f'{family.alias}[debool({axis.alias})]', reference,
            definition_raw=f'@{{{family.alias}|nomn}}',
        )
        edited = self._update(reference, convention=f'Local @{{{family.alias}|nomn}}')
        self.assertEqual(edited.status_code, status.HTTP_200_OK, edited.data)

        url = f'/api/rsforms/{operation.result_id}'
        response = self.client.patch(f'{url}/reset-aliases')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        def check_result():
            details = self.client.get(f'{url}/details').data
            rows = {item['id']: item for item in details['items']}
            self.assertIn(family.pk, details['projected'])
            self.assertNotIn(own.pk, details['projected'])
            self.assertEqual(rows[local_function.pk]['alias'], 'F1')
            self.assertEqual(rows[family.pk]['alias'], 'F2')
            self.assertEqual(rows[reference.pk]['alias'], 'F3')
            self.assertEqual(rows[own.pk]['alias'], 'D1')
            self.assertEqual(rows[own.pk]['definition_formal'], f'F2[debool({axis.alias})]')
            self.assertEqual(rows[own.pk]['definition_raw'], '@{F2|nomn}')
            self.assertIn('F2[', rows[reference.pk]['definition_formal'])
            self.assertEqual(rows[reference.pk]['convention'], 'Local @{F2|nomn}')

        check_result()
        changed = self._update(source_term, term_raw='Changed')
        self.assertEqual(changed.status_code, status.HTTP_200_OK, changed.data)
        check_result()
        refreshed = self._row(operation, source_term, 'family')
        self.assertEqual(refreshed.pk, family.pk)
        self.assertIn('Changed', refreshed.term_raw)
        source_term.refresh_from_db()
        self.assertEqual(source_term.alias, 'D1')

    def test_refresh_updates_projection_order_and_keeps_own_rows(self):
        first = self.source.insert_last('D1', definition_formal='X1')
        second = self.source.insert_last('D2', definition_formal='X1')
        relativization = self._relativize()
        projected_first = self._row(relativization, first, 'family')
        projected_second = self._row(relativization, second, 'family')
        own = self._create_term(relativization.result_id, 'D99', 'X1', projected_first)

        def move():
            response = self.client.patch(f'/api/rsforms/{self.source.model.pk}/move-cst', {
                'items': [second.pk], 'move_to': first.order,
            }, format='json')
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        self.assertLess(projected_first.order, projected_second.order)
        move()
        projected_first.refresh_from_db()
        projected_second.refresh_from_db()
        own.refresh_from_db()
        self.assertLess(projected_second.order, own.order)
        self.assertLess(own.order, projected_first.order)
        relativization.result.refresh_from_db()
        revision = relativization.result.time_update
        move()
        relativization.result.refresh_from_db()
        self.assertEqual(relativization.result.time_update, revision)

    def test_protect_projected_attributions_from_direct_removal(self):
        attribute = self.source.insert_last('X2', term_raw='Attribute', convention='An attribute.')
        source_attribution = {'container': self.base.pk, 'attribute': attribute.pk}
        Attribution.objects.create(container=self.base, attribute=attribute)
        relativization = self._relativize()
        container_id, attribute_id = relativization.relativization.attribution[0]
        managed = {'container': container_id, 'attribute': attribute_id}
        own = self._create_term(relativization.result_id, 'D99', 'X1', Constituenta.objects.get(pk=container_id))
        local = Attribution.objects.create(container_id=container_id, attribute=own)
        for endpoint, payload in (
            ('delete-attribution', managed),
            ('clear-attributions', {'target': container_id}),
        ):
            with self.subTest(endpoint=endpoint):
                response = self.client.patch(
                    f'/api/rsforms/{relativization.result_id}/{endpoint}', payload, format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
                self.assertIn('container', response.data)
                self.assertTrue(
                    Attribution.objects.filter(container_id=container_id, attribute_id=attribute_id).exists()
                )
                self.assertTrue(Attribution.objects.filter(pk=local.pk).exists())

        response = self.client.patch(
            f'/api/rsforms/{self.source.model.pk}/delete-attribution', source_attribution, format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertFalse(Attribution.objects.filter(container_id=container_id, attribute_id=attribute_id).exists())
        self.assertTrue(Attribution.objects.filter(pk=local.pk).exists())

    def test_block_removing_relativization_source_replica_without_rewiring(self):
        replica = self.oss.create_replica(self.source_operation)
        relativization = self._relativize(source_operation=replica)
        for endpoint, target in (('delete-operation', self.source_operation), ('delete-replica', replica)):
            with self.subTest(endpoint=endpoint):
                response = self.client.patch(f'/api/oss/{self.oss.model.pk}/{endpoint}', {
                    'target': target.pk, 'layout': [],
                }, format='json')
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
                self.assertIn('target', response.data)
                self.assertTrue(relativization.getQ_arguments().filter(argument=replica).exists())

        response = self.client.patch(f'/api/oss/{self.oss.model.pk}/delete-replica', {
            'target': replica.pk, 'layout': [], 'keep_connections': True,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(relativization.getQ_arguments().filter(argument=self.source_operation).exists())

    def test_clone_older_graph_with_detached_relativization_source(self):
        relativization = self._relativize()
        self.source_operation.delete()
        self.assertFalse(relativization.getQ_arguments().exists())

        clone = clone_oss(self.oss.model, self.user, {'title': 'Copy', 'alias': 'Copy', 'location': 'test'})
        operation = Operation.objects.get(oss=clone, operation_type=OperationType.RELATIVIZATION)
        self.assertNotEqual(operation.relativization.source_id, self.source.model.pk)
        target = Constituenta.objects.get(pk=operation.relativization.parameters['target'])
        self.assertEqual(target.schema_id, operation.relativization.source_id)
        managed = self._row(operation, target, 'axis')
        self.assertEqual(managed.schema_id, operation.result_id)

    def test_inline_synthesis_cannot_substitute_a_managed_receiver_original(self):
        relativization = self._relativize()
        managed = self._row(relativization, self.base, 'carrier')
        before = list(Constituenta.objects.filter(schema_id=relativization.result_id).values_list('pk', flat=True))
        response = self.client.patch('/api/rsforms/inline-synthesis', {
            'receiver': relativization.result_id,
            'source': self.other.model.pk,
            'items': [self.other_base.pk],
            'substitutions': [{'original': managed.pk, 'substitution': self.other_base.pk}],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
        self.assertEqual(
            list(Constituenta.objects.filter(schema_id=relativization.result_id).values_list('pk', flat=True)), before,
        )

    def test_reparent_stores_new_coordinates_and_other_edits_preserve_them(self):
        block = self.oss.create_block(title='Destination')
        relativization = self._relativize()
        old_node = OperationSchema.layoutQ(self.oss.model.pk).data[0]
        block_node = {'nodeID': f'b{block.pk}', 'x': 500, 'y': 500, 'width': 200, 'height': 140}
        position = {'x': 520, 'y': 540, 'width': 150, 'height': 40}
        details = {'title': 'Relative', 'alias': 'Relative', 'parent': block.pk}
        moved = self._relativize(
            existing=relativization, item_data=details, position=position, layout=[old_node, block_node],
        )
        self.assertEqual(moved.parent_id, block.pk)
        expected = [block_node, {'nodeID': old_node['nodeID'], **position}]
        self.assertEqual(OperationSchema.layoutQ(self.oss.model.pk).data, expected)
        self._relativize(existing=moved, item_data=details | {'title': 'A changed title'})
        self.assertEqual(OperationSchema.layoutQ(self.oss.model.pk).data, expected)


@skipUnlessDBFeature('has_select_for_update_nowait')
class TestConcurrentRelativization(TransactionTestCase):
    ''' Verify lock order on a database with independent row locks. '''

    def test_reconfiguration_waits_for_result_before_locking_operation(self):
        user = User.objects.create(username='Relativization editor')
        client = APIClient()
        client.force_authenticate(user=user)
        oss = OperationSchema.create(alias='OSS', title='Operations', owner=user)
        source = RSForm.create(alias='Source', title='Source', owner=user)
        target = source.insert_last('X1', term_raw='Vertices', convention='Vertices in the source.')
        source.model.refresh_from_db()
        source_operation = oss.create_operation(operation_type=OperationType.INPUT, result=source.model)
        url = f'/api/oss/{oss.model.pk}/create-relativization'
        data = {
            'source_operation': source_operation.pk,
            'source_time_update': source.model.time_update.isoformat(),
            'target': target.pk,
            'excluded': [],
            'locale': 'en',
            'context_name': 'context',
            'item_data': {'alias': 'Relative', 'title': 'Relative', 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
        }
        created = client.post(url, data, format='json')
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        operation = Operation.objects.get(pk=created.data['new_operation'])
        result_id = operation.result_id
        generated_id = operation.relativization.rows.get(role='carrier').result_id
        waiting_for_result = Event()

        def observe_result_lock(execute, sql, params, many, context):
            if 'FOR UPDATE' in sql and 'library_libraryitem' in sql and result_id in (params or ()):
                waiting_for_result.set()
            return execute(sql, params, many, context)

        def reconfigure():
            thread_client = APIClient()
            thread_client.force_authenticate(user=user)
            with connection.execute_wrapper(observe_result_lock):
                try:
                    return thread_client.post(url, data | {'existing_operation': operation.pk}, format='json')
                finally:
                    connections.close_all()

        convention = 'A local edit during reconfiguration.'
        with ThreadPoolExecutor(max_workers=1) as executor:
            with transaction.atomic():
                LibraryItem.objects.select_for_update().get(pk=result_id)
                future = executor.submit(reconfigure)
                self.assertTrue(waiting_for_result.wait(timeout=10), 'Reconfiguration did not lock the result row.')
                Operation.objects.select_for_update(nowait=True).get(pk=operation.pk)
                edited = client.patch(f'/api/rsforms/{result_id}/update-cst', {
                    'target': generated_id, 'item_data': {'convention': convention},
                }, format='json')
                self.assertEqual(edited.status_code, status.HTTP_200_OK, edited.data)
            saved = future.result(timeout=20)
        self.assertEqual(saved.status_code, status.HTTP_201_CREATED, saved.data)
        self.assertEqual(Constituenta.objects.get(pk=generated_id).convention, convention)
