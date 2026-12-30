import { CstType } from '@rsconcept/domain/library/rsform';
import { type EvalStatus } from '@rsconcept/domain/library/rsmodel';
import { inferEvalStatus } from '@rsconcept/domain/library/rsmodel-api';
import { type Value } from '@rsconcept/domain/rslang';

/**
 * Status of a local evaluator run.
 * Base-set concepts use stored-value status separately; a typed expression is judged as a calculation.
 */
export function inferLocalCalculationStatus(value: Value | null, calculated: boolean, modified: boolean): EvalStatus {
  return inferEvalStatus(value, CstType.TERM, calculated && !modified);
}
