'use client';

import { type OperationSchema, type Substitution } from '@rsconcept/domain/library';

import { PickSubstitutions } from '@/features/rsform/components/pick-substitutions';

import { TextArea } from '@/components/input';

import { useSynthesisValidation } from '../use-synthesis-validation';

interface TabSubstitutionsProps {
  oss: OperationSchema;
  inputs: number[];
  substitutions: Substitution[];
  onChangeSubstitutions: (newValue: Substitution[]) => void;
}

export function TabSubstitutions({ oss, inputs, substitutions, onChangeSubstitutions }: TabSubstitutionsProps) {
  const { schemas, suggestions, message, isCorrect } = useSynthesisValidation(oss, inputs, substitutions);

  return (
    <div className='cc-fade-in cc-column mt-3'>
      <PickSubstitutions
        schemas={schemas}
        rows={8}
        value={substitutions}
        onChange={onChangeSubstitutions}
        suggestions={suggestions}
      />

      <TextArea
        disabled
        value={message}
        rows={4}
        areaClassName={isCorrect ? '' : 'border-accent-red-foreground border-2'}
      />
    </div>
  );
}
