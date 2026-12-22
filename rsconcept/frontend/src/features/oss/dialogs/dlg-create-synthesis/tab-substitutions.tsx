'use client';

import { type ReactNode } from 'react';

import { type OperationSchema } from '@rsconcept/domain/library';
import { type Substitution } from '@rsconcept/domain/library/rsform';

import { PickSubstitutions } from '@/features/rsform/components/pick-substitutions';

import { TextArea } from '@/components/input';
import { type CreateFieldProps } from '@/utils/forms';

import { useSynthesisValidation } from '../use-synthesis-validation';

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
  const { schemas, suggestions, message, isCorrect } = useSynthesisValidation(oss, inputs, substitutions);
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
            suggestions={suggestions}
          />
        )}
      </SubstitutionsField>

      <TextArea
        disabled
        value={message}
        rows={4}
        areaClassName={isCorrect ? '' : 'border-accent-red-foreground border-2'}
      />
    </div>
  );
}
