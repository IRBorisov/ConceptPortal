import { type Constituenta, type RSForm } from '@rsconcept/domain/library';

/** Generated axioms have no inheritance link, but the operation still owns their formal definition. */
export function isManagedConstituenta(cst: Constituenta): boolean {
  return cst.is_inherited || !!cst.is_projected;
}

function everySelected(schema: RSForm, ids: number[], allows: (cst: Constituenta) => boolean): boolean {
  return (
    ids.length > 0 &&
    ids.every(id => {
      const cst = schema.cstByID.get(id);
      return !!cst && allows(cst);
    })
  );
}

/** Deletion and reordering must be valid for the entire selection. */
export function areOwnConstituents(schema: RSForm, ids: number[]): boolean {
  return everySelected(schema, ids, cst => !isManagedConstituenta(cst));
}

/** Ordinary inheritance allows local changes to the crucial flag. Relativization controls it. */
export function canToggleCrucial(schema: RSForm, ids: number[]): boolean {
  return everySelected(schema, ids, cst => !cst.is_projected);
}
