'use client';

import { useEffect } from 'react';

import { type OperationSchema } from '@rsconcept/domain/library';
import { type Substitution } from '@rsconcept/domain/library/rsform';

import { useSynthesisValidation } from '../use-synthesis-validation';

interface SubstitutionValiditySyncProps {
  oss: OperationSchema;
  inputs: number[];
  substitutions: Substitution[];
  onValidityChange: (isCorrect: boolean) => void;
}

/** Suspends while schemas load; reports substitution table validity to the parent. */
export function SubstitutionValiditySync({
  oss,
  inputs,
  substitutions,
  onValidityChange
}: SubstitutionValiditySyncProps) {
  const { isCorrect } = useSynthesisValidation(oss, inputs, substitutions);

  useEffect(
    function syncSubstitutionValidity() {
      onValidityChange(isCorrect);
    },
    [isCorrect, onValidityChange]
  );

  return null;
}
