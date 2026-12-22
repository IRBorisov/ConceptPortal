import { useTx } from '@/i18n';
import { type OperationSchema, type Substitution } from '@rsconcept/domain/library';
import { SubstitutionValidator } from '@rsconcept/domain/library/oss-api';

import { describeSubstitutionError } from '@/features/oss/labels';
import { useRSForms } from '@/features/rsform/backend/use-rsforms';

export function useSynthesisValidation(oss: OperationSchema, inputs: number[], substitutions: Substitution[]) {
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
  return {
    schemas,
    suggestions: validator.suggestions,
    isCorrect,
    message: validationMessages.join('\n') || tx('tx.substitution.table.validate.success')
  };
}
