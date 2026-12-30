import { describe, expect, it } from 'vitest';

import { EvalStatus } from '@rsconcept/domain/library/rsmodel';

import { inferLocalCalculationStatus } from './local-calculation-status';

describe('inferLocalCalculationStatus', () => {
  it('marks a finished calculation as having data', () => {
    expect(inferLocalCalculationStatus(1, true, false)).toBe(EvalStatus.HAS_DATA);
  });

  it('marks an edited expression as pending after a previous calculation', () => {
    expect(inferLocalCalculationStatus(1, true, true)).toBe(EvalStatus.NOT_PROCESSED);
  });

  it('marks an expression that has not been calculated yet as pending', () => {
    expect(inferLocalCalculationStatus(null, false, true)).toBe(EvalStatus.NOT_PROCESSED);
  });
});
