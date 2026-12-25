''' Identify inherited constituents from a derived schema. '''
from rest_framework import status

from apps.library.models import AccessPolicy, Editor
from apps.oss.models import Inheritance, Operation, OperationSchema, OperationType, RelativizationRow, Substitution
from apps.rsform.models import Constituenta, RSForm
from shared.EndpointTester import EndpointTester


class TestInheritedSubstitutions(EndpointTester):
    ''' Route identifications of inherited constituents to the source schema or synthesis table. '''

    def setUp(self):
        super().setUp()
        self.oss = OperationSchema.create(alias='OSS', title='Operations', owner=self.user, location='test')
        self.ks1, self.op1 = self._input('KS1')
        self.ks1X1 = self.ks1.insert_last('X1', term_raw='People')
        self.ks1X2 = self.ks1.insert_last('X2', term_raw='Roles')
        self.ks1D1 = self.ks1.insert_last('D1', definition_formal='X1 X2', term_raw='Assignments')

        self.ks2, self.op2 = self._input('KS2')
        self.ks2X1 = self.ks2.insert_last('X1', term_raw='People again')
        self.ks2X2 = self.ks2.insert_last('X2', term_raw='Posts')

        self.ks3, self.op3 = self._input('KS3')
        self.ks3X1 = self.ks3.insert_last('X1', term_raw='Units')

    def _input(self, alias: str) -> tuple[RSForm, Operation]:
        schema = RSForm.create(alias=alias, title=alias, owner=self.user, location='test')
        operation = self.oss.create_operation(
            alias=alias,
            operation_type=OperationType.INPUT,
            result=schema.model
        )
        return schema, operation

    def _synthesize(self, alias: str, left: Operation, right: Operation, substitutions=()) -> Operation:
        response = self.client.post(f'/api/oss/{self.oss.model.pk}/create-synthesis', {
            'item_data': {'alias': alias, 'title': alias, 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
            'arguments': [left.pk, right.pk],
            'substitutions': [
                {'original': original.pk, 'substitution': replacement.pk}
                for original, replacement in substitutions
            ],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return Operation.objects.get(pk=response.data['new_operation'])

    def _child(self, operation: Operation, parent: Constituenta) -> Constituenta:
        return Inheritance.objects.get(operation=operation, parent=parent).child

    def _substitute(self, schema_id: int, original: Constituenta, replacement: Constituenta):
        return self.client.patch(f'/api/rsforms/{schema_id}/substitute', {
            'substitutions': [{'original': original.pk, 'substitution': replacement.pk}],
        }, format='json')

    def test_same_source_identification_runs_in_the_origin_schema(self):
        synthesis = self._synthesize('S12', self.op1, self.op2)
        original = self._child(synthesis, self.ks1X1)
        replacement = self._child(synthesis, self.ks1X2)
        derived_term = self._child(synthesis, self.ks1D1)

        response = self._substitute(synthesis.result_id, original, replacement)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        self.assertFalse(Constituenta.objects.filter(pk=self.ks1X1.pk).exists())
        self.ks1D1.refresh_from_db()
        derived_term.refresh_from_db()
        self.assertEqual(self.ks1D1.definition_formal, 'X2 X2')
        self.assertEqual(derived_term.definition_formal, 'X2 X2')
        self.assertFalse(Constituenta.objects.filter(pk=original.pk).exists())
        self.assertEqual(synthesis.getQ_substitutions().count(), 0)

    def test_different_sources_add_a_row_to_the_synthesis_table(self):
        synthesis = self._synthesize('S12', self.op1, self.op2)
        original = self._child(synthesis, self.ks1X1)
        replacement = self._child(synthesis, self.ks2X1)
        derived_term = self._child(synthesis, self.ks1D1)

        response = self._substitute(synthesis.result_id, original, replacement)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        table = list(synthesis.getQ_substitutions())
        self.assertEqual(len(table), 1)
        self.assertEqual(table[0].original_id, self.ks1X1.pk)
        self.assertEqual(table[0].substitution_id, self.ks2X1.pk)
        self.assertTrue(Constituenta.objects.filter(pk=self.ks1X1.pk).exists())
        self.assertFalse(Constituenta.objects.filter(pk=original.pk).exists())
        derived_term.refresh_from_db()
        survivor = self._child(synthesis, self.ks2X1)
        self.assertIn(survivor.alias, derived_term.definition_formal)

    def test_chain_same_source_identification_reaches_the_origin(self):
        first = self._synthesize('S12', self.op1, self.op2)
        second = self._synthesize('S123', first, self.op3)
        original = self._child(second, self._child(first, self.ks1X1))
        replacement = self._child(second, self._child(first, self.ks1X2))

        response = self._substitute(second.result_id, original, replacement)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        self.assertFalse(Constituenta.objects.filter(pk=self.ks1X1.pk).exists())
        self.assertFalse(Inheritance.objects.filter(parent=self.ks1X1).exists())
        self.assertEqual(first.getQ_substitutions().count(), 0)
        self.assertEqual(second.getQ_substitutions().count(), 0)
        self.ks1D1.refresh_from_db()
        self.assertEqual(self.ks1D1.definition_formal, 'X2 X2')

    def test_chain_different_sources_updates_the_intermediate_table(self):
        first = self._synthesize('S12', self.op1, self.op2)
        second = self._synthesize('S123', first, self.op3)
        original = self._child(second, self._child(first, self.ks1X1))
        replacement = self._child(second, self._child(first, self.ks2X1))

        response = self._substitute(second.result_id, original, replacement)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        table = list(first.getQ_substitutions())
        self.assertEqual(len(table), 1)
        self.assertEqual(table[0].original_id, self.ks1X1.pk)
        self.assertEqual(table[0].substitution_id, self.ks2X1.pk)
        self.assertEqual(second.getQ_substitutions().count(), 0)
        self.assertFalse(
            Inheritance.objects.filter(operation=second, parent__schema_id=first.result_id, child=original).exists()
        )

    def test_diamond_synthesis_identifies_duplicates_in_the_meeting_operation(self):
        left = self._synthesize('Left', self.op1, self.op2)
        right = self._synthesize('Right', self.op1, self.op3)
        diamond = self._synthesize('Diamond', left, right)
        original = self._child(diamond, self._child(left, self.ks1X1))
        replacement = self._child(diamond, self._child(right, self.ks1X1))
        self.assertNotEqual(original.pk, replacement.pk)

        response = self._substitute(diamond.result_id, original, replacement)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        table = list(diamond.getQ_substitutions())
        self.assertEqual(len(table), 1)
        self.assertEqual(table[0].original_id, self._child(left, self.ks1X1).pk)
        self.assertEqual(table[0].substitution_id, self._child(right, self.ks1X1).pk)
        self.assertTrue(Constituenta.objects.filter(pk=self.ks1X1.pk).exists())
        self.assertEqual(
            Constituenta.objects.filter(
                schema_id=diamond.result_id,
                as_child__parent__as_child__parent=self.ks1X1
            ).count(),
            1
        )

    def test_diamond_duplicate_pairs_in_one_request_share_the_source_substitution(self):
        left = self._synthesize('Left', self.op1, self.op2)
        right = self._synthesize('Right', self.op1, self.op3)
        diamond = self._synthesize('Diamond', left, right)
        left_original = self._child(diamond, self._child(left, self.ks1X1))
        left_replacement = self._child(diamond, self._child(left, self.ks1X2))
        right_original = self._child(diamond, self._child(right, self.ks1X1))
        right_replacement = self._child(diamond, self._child(right, self.ks1X2))

        response = self.client.patch(f'/api/rsforms/{diamond.result_id}/substitute', {
            'substitutions': [
                {'original': left_original.pk, 'substitution': left_replacement.pk},
                {'original': right_original.pk, 'substitution': right_replacement.pk},
            ],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertFalse(Constituenta.objects.filter(pk=self.ks1X1.pk).exists())
        self.assertTrue(Constituenta.objects.filter(pk=self.ks1X2.pk).exists())
        self.assertEqual(diamond.getQ_substitutions().count(), 0)
        self.assertFalse(Constituenta.objects.filter(pk=left_original.pk).exists())
        self.assertFalse(Constituenta.objects.filter(pk=right_original.pk).exists())

    def test_own_original_can_be_replaced_by_an_inherited_constituent(self):
        synthesis = self._synthesize('S12', self.op1, self.op2)
        inherited = self._child(synthesis, self.ks2X1)
        own = RSForm(synthesis.result).insert_last('D9', definition_formal=inherited.alias, term_raw='Local')

        response = self._substitute(synthesis.result_id, own, inherited)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertFalse(Constituenta.objects.filter(pk=own.pk).exists())
        self.assertTrue(Constituenta.objects.filter(pk=inherited.pk).exists())
        self.assertEqual(synthesis.getQ_substitutions().count(), 0)

    def test_inherited_original_cannot_be_replaced_by_a_local_constituent(self):
        synthesis = self._synthesize('S12', self.op1, self.op2)
        inherited = self._child(synthesis, self.ks1X1)
        own = RSForm(synthesis.result).insert_last('D9', definition_formal=inherited.alias, term_raw='Local')

        response = self._substitute(synthesis.result_id, inherited, own)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
        self.assertTrue(Constituenta.objects.filter(pk=inherited.pk).exists())
        self.assertTrue(Constituenta.objects.filter(pk=own.pk).exists())

    def test_projected_constituent_stays_protected(self):
        synthesis = self._synthesize('S12', self.op1, self.op2)
        target = self._child(synthesis, self.ks1X1)
        self.ks1.model.refresh_from_db()
        RSForm(synthesis.result).model.refresh_from_db()
        response = self.client.post(f'/api/oss/{self.oss.model.pk}/create-relativization', {
            'source_operation': synthesis.pk,
            'source_time_update': synthesis.result.time_update.isoformat(),
            'target': target.pk,
            'excluded': [],
            'locale': 'en',
            'context_name': 'context',
            'item_data': {'alias': 'Relative', 'title': 'Relative', 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        relativization = Operation.objects.get(pk=response.data['new_operation'])
        projected = RelativizationRow.objects.filter(
            relativization=relativization.relativization, role='axis'
        ).first()
        other = self._child(relativization, self._child(synthesis, self.ks1X2))
        self.assertIsNotNone(projected)

        rejected = self._substitute(relativization.result_id, projected.result, other)
        self.assertEqual(rejected.status_code, status.HTTP_400_BAD_REQUEST, rejected.data)

    def test_relativization_constituents_stay_protected(self):
        self.ks1.model.refresh_from_db()
        response = self.client.post(f'/api/oss/{self.oss.model.pk}/create-relativization', {
            'source_operation': self.op1.pk,
            'source_time_update': self.ks1.model.time_update.isoformat(),
            'target': self.ks1X1.pk,
            'excluded': [self.ks1X2.pk],
            'locale': 'en',
            'context_name': 'context',
            'item_data': {'alias': 'Relative', 'title': 'Relative', 'parent': None},
            'layout': [],
            'position': {'x': 0, 'y': 0, 'width': 150, 'height': 40},
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        relativization = Operation.objects.get(pk=response.data['new_operation'])
        original = Inheritance.objects.get(operation=relativization, parent=self.ks1X2).child
        replacement = Inheritance.objects.get(operation=relativization, parent=self.ks1D1).child

        result = self._substitute(relativization.result_id, original, replacement)
        self.assertEqual(result.status_code, status.HTTP_400_BAD_REQUEST, result.data)
        self.assertTrue(Constituenta.objects.filter(pk=self.ks1X2.pk).exists())
        self.assertTrue(Constituenta.objects.filter(pk=original.pk).exists())

    def test_identification_requires_edit_rights_on_the_source_schema(self):
        synthesis = self._synthesize('S12', self.op1, self.op2)
        original = self._child(synthesis, self.ks1X1)
        replacement = self._child(synthesis, self.ks1X2)
        self.ks1.model.access_policy = AccessPolicy.PROTECTED
        self.ks1.model.owner = self.user2
        self.ks1.model.save(update_fields=['access_policy', 'owner'])
        Editor.objects.filter(item=self.ks1.model).delete()

        response = self._substitute(synthesis.result_id, original, replacement)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN, response.data)
        self.assertTrue(Constituenta.objects.filter(pk=self.ks1X1.pk).exists())

    def test_multiple_pairs_from_the_terminal_schema(self):
        first = self._synthesize('S12', self.op1, self.op2)
        second = self._synthesize('S123', first, self.op3)
        same_source_original = self._child(second, self._child(first, self.ks1X1))
        same_source_replacement = self._child(second, self._child(first, self.ks1X2))
        cross_original = self._child(second, self._child(first, self.ks2X2))
        cross_replacement = self._child(second, self.ks3X1)

        response = self.client.patch(f'/api/rsforms/{second.result_id}/substitute', {
            'substitutions': [
                {'original': same_source_original.pk, 'substitution': same_source_replacement.pk},
                {'original': cross_original.pk, 'substitution': cross_replacement.pk},
            ],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertFalse(Constituenta.objects.filter(pk=self.ks1X1.pk).exists())
        table = list(second.getQ_substitutions())
        self.assertEqual(len(table), 1)
        self.assertEqual(table[0].original_id, self._child(first, self.ks2X2).pk)
        self.assertEqual(table[0].substitution_id, self.ks3X1.pk)

    def test_existing_table_row_is_preserved_when_adding_from_the_result(self):
        synthesis = self._synthesize(
            'S12', self.op1, self.op2, substitutions=[(self.ks1X2, self.ks2X2)]
        )
        original = self._child(synthesis, self.ks1X1)
        replacement = self._child(synthesis, self.ks2X1)

        response = self._substitute(synthesis.result_id, original, replacement)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        rows = {
            (sub.original_id, sub.substitution_id)
            for sub in synthesis.getQ_substitutions()
        }
        self.assertEqual(rows, {
            (self.ks1X2.pk, self.ks2X2.pk),
            (self.ks1X1.pk, self.ks2X1.pk),
        })
        self.assertEqual(Substitution.objects.filter(operation=synthesis).count(), 2)
