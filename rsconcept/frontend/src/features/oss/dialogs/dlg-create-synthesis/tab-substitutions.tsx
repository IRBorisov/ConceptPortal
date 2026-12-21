'use client';

import { type ReactNode } from 'react';

import { useTx } from '@/i18n';
import { type OperationSchema } from '@rsconcept/domain/library';
import { SubstitutionValidator } from '@rsconcept/domain/library/oss-api';
import { type Substitution } from '@rsconcept/domain/library/rsform';

import { describeSubstitutionError } from '@/features/oss/labels';
import { useRSForms } from '@/features/rsform/backend/use-rsforms';
import { PickSubstitutions } from '@/features/rsform/components/pick-substitutions';

import { TextArea } from '@/components/input';
import { type CreateFieldProps } from '@/utils/forms';

interface DlgCreateSynthesisSubstitutionFields {
  SubstitutionsField: (props: CreateFieldProps<Substitution[]>) => ReactNode;
}

interface TabSubstitutionsProps {
  oss: OperationSchema;
  inputs: number[];
  substitutions: Substitution[];
  fields: DlgCreateSynthesisSubstitutionFields;
}

export function TabSubstitutions({ oss, inputs, substitutions, fields }: TabSubstitutionsProps) {
  const tx = useTx();
  const schemasIDs = inputs
    .map(id => oss.operationByID.get(id)!)
    .map(operation => operation.result)
    .filter(id => id !== null);
  const schemas = useRSForms(schemasIDs);

  const validator = new SubstitutionValidator(schemas, substitutions);
  const isCorrect = validator.validate({ allowFunctionStructure: true });
  const validationMessages = isCorrect ? [] : validator.errors.map(error => describeSubstitutionError(error));
  if (validator.functionStructureWarnings.size > 0) {
    validationMessages.push(tx('tx.substitution.warning.functionStructure'));
  }
  const hasMessages = validationMessages.length > 0;
  const { SubstitutionsField } = fields;

  return (
    <div className='cc-fade-in cc-column mt-4'>
      <SubstitutionsField>
        {field => (
          <PickSubstitutions
            schemas={schemas}
            rows={8}
            value={field.state.value ?? []}
            onChange={field.handleChange}
            suggestions={validator.suggestions}
          />
        )}
      </SubstitutionsField>

      <TextArea
        disabled
        value={hasMessages ? validationMessages.join('\n') : tx('tx.substitution.table.validate.success')}
        rows={4}
        areaClassName={hasMessages ? 'border-accent-red-foreground border-2' : ''}
      />
    </div>
  );
}
