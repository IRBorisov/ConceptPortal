import { useTx } from '@/i18n';

export function HelpSubstitutionsEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.substitution.table')}</h1>
      <p>Each pair in the table specifies which constituent replaces another.</p>
      <p>
        In a synthesised CS you can identify inherited constituents. If both arrived along the same inheritance path
        from one source CS, the identification is applied in that source CS. If copies of one concept arrived through
        different branches of a diamond, or the constituents came from different CSs, the pair is added to the
        identification table of the synthesis operation where those concepts first appear together. You can therefore
        assemble the synthesis graph without identifications and set them later from the terminal CS.
      </p>
      <p>
        Pairing a function (F) with a generic structure (S) shows a warning about different classes below the table. You
        can still click Create in the synthesis dialog.
      </p>
      <p>
        The identification table imposes the following constraints:
        <ul>
          <li>a constituent may be the deleted element in only one identification</li>
          <li>deleted constituents cannot be substitutes in any identification</li>
          <li>base sets can only substitute other base sets</li>
          <li>constant sets can only substitute other constant sets</li>
          <li>
            when identifying constituents other than base and constant sets, their typifications must match, taking
            other identifications into account
          </li>
          <li>logical expressions can only substitute other logical expressions</li>
          <li>
            when identifying parameterised constituents, the number and typifications of their arguments must match
          </li>
          <li>after applying the table there must be no circular dependency in formal definitions (logical cycle)</li>
        </ul>
      </p>
    </>
  );
}
