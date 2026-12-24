import { useTx } from '@/i18n';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpConceptRelativizationEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.oss.relativization')}</h1>
      <p>
        <b>Relativization</b> lets one <LinkTopic text='conceptual schema' topic={HelpTopic.CC_SYSTEM} /> describe
        several situations of the same kind. A schema for one shift lists its staff and the workers available for duty.
        After relativization, you can specify a different set of available workers for each shift.
      </p>
      <h2>Where to start</h2>
      <ul>
        <li>
          <b>Standalone schema.</b> Open “{tx('tx.general.editing')}” in the source schema and choose “
          {tx('tx.schema.relativization.hint')}”. Later changes to the source will not affect this schema.
        </li>
        <li>
          <b>OSS operation.</b> On the <LinkTopic text='OSS graph' topic={HelpTopic.UI_OSS_GRAPH} />, choose “Add” → “
          {tx('tx.oss.relativization')}” and select a source schema. The result stays linked to it.
        </li>
      </ul>
      <h2>How to define contexts</h2>
      <ol>
        <li>
          <b>{tx('tx.oss.relativization.target.focus')}.</b> Select “shift roster”. One <b>context</b> is one roster.
          For a <LinkTopic text='generic structure' topic={HelpTopic.CC_CONSTITUENTA} />, the context is one complete
          value. For a base set, it is a subset of its elements.
        </li>
        <li>
          <b>{tx('tx.oss.relativization.context.name')}.</b> Enter “shift”. The Portal adds this name to terms, such as{' '}
          <i>available workers (context “shift”)</i>.
        </li>
        <li>
          <b>{tx('tx.oss.relativization.excluded')}.</b> Select “workers” to share one list of workers across shifts.
          Leave “available workers” unchecked to specify a set for each shift. Excluded concepts stay in the schema.
          Clear a checkbox to assign values by context again.
        </li>
      </ol>
      <p>
        Check the title and alias under “{tx('tx.schema.new.short')}” or “{tx('tx.operation.passport')}”. If the OSS
        contains blocks, you can select a parent block. Choose “{tx('tx.lib.description.add')}” to enter a description.
        Choose “{tx('tx.general.create')}” to open the result.
      </p>
      <h2>What appears in the schema</h2>
      <p>
        The <b>set of contexts</b> holds the shift rosters. A <b>relation by context</b> pairs each shift with its set
        of available workers. Only workers on the roster can be available. Suppose Anna and Boris work the first shift
        and Boris and Vera work the second.
      </p>
      <ul>
        <li>Only Anna is available on the first shift. The value is a set containing one worker.</li>
        <li>Nobody is available on the second shift. The value is the empty set. The pair is still required.</li>
      </ul>
      <p>
        The <b>derelativizer</b> is a helper function. It takes a context and a relation, finds the pair for that
        context and returns its second component. It returns the set containing Anna for the first shift and the empty
        set for the second. The Portal adds this function when a formula needs it.
      </p>
      <h2>Which axioms the Portal adds</h2>
      <p>
        Open an axiom in the list of constituents. The text definition gives the condition and the comment explains its
        purpose.
      </p>
      <ul>
        <li>
          <b>Existence and uniqueness axiom.</b> Each new relation must contain exactly one pair per context. If two
          workers are available, put both in the same set. Two different pairs for one shift are invalid.
        </li>
        <li>
          <b>Value constraint axiom.</b> If the type no longer expresses the original constraint, this axiom checks it
          for each context. Vera cannot be available on the first shift because she is absent from its roster. A
          constraint may also apply to the focus itself.
        </li>
        <li>
          <b>Shared value constraint axiom.</b> If you exclude “available workers”, the same set must be valid for both
          shifts. Only Boris can belong to it. The empty set is also valid.
        </li>
      </ul>
      <h2>How formulas change</h2>
      <p>
        To form the set of contexts, the Portal applies an outer{' '}
        <LinkTopic text='power-set operator' topic={HelpTopic.RSL_TYPIFICATION} /> to the type of the focus. A dependent
        term becomes a function. When the body of a function or predicate or the domain of a parameter depends on
        context, the context becomes its first argument. Choose the shift first, then a worker on that shift. Value
        dependencies stop at excluded concepts.
      </p>
      <p>
        The Portal checks dependent axioms and statements in all contexts. If another formula being relativized refers
        to such a condition, the Portal creates a <b>context-specific condition predicate</b> to check it in a single
        context.
      </p>
      <p>
        Suppose <code>S1</code> is the set of workers on a shift and <code>T1</code> means “the shift has at least two
        workers” (<code>card(S1)≥2</code>). Statement <code>T2</code> also allows an empty shift (<code>T1 ∨ S1=∅</code>
        ). With <code>S1</code> as the focus, the Portal defines <code>P1</code> as <code>[c∈S1] card(c)≥2</code>. Now{' '}
        <code>T1</code> applies to all shifts (<code>∀c∈S1 P1[c]</code>). In <code>T2</code>, the Portal replaces the
        reference to <code>T1</code> with <code>P1[c]</code> so both conditions refer to the same shift (
        <code>∀c∈S1 (P1[c] ∨ c=∅)</code>).
      </p>
      <h2>How to edit a linked schema</h2>
      <p>
        Right-click the relativization node on the OSS graph and choose “{tx('tx.general.edit')}”. Change the parameters
        and choose “{tx('tx.general.save')}” to recalculate the same schema. Edit terms, text definitions and comments
        in the result. You can rename one constituent or choose “{tx('tx.schema.order.rename')}” for the entire schema.
        Names in the source stay the same. Recalculation keeps each local name if the constituent’s type is unchanged.
      </p>
      <p>
        In a linked schema, a dashed border marks all constituents generated by the operation, including mandatory
        axioms. You cannot delete or reorder them manually. You can still delete or reorder constituents you added
        yourself.
      </p>
      <p>
        When you add a constituent to the source schema, the Portal places its successor after the successor of the
        preceding constituent. Edits and deletions preserve the relative order of the remaining constituents. Where
        formal dependencies require it, the Portal moves constituents below those they reference. This also applies to
        constituents you added to the result yourself.
      </p>
      <p>
        When changes propagate or parameters change, the OSS preserves your edits to surviving constituents. Other texts
        are recalculated. To change formal expressions of inherited constituents or generated artifacts, edit the source
        schema or the relativization parameters. When the focus is a base set, the context structure inherits from it
        and the copy of the base set is a generated artifact.
      </p>
      <h2>
        When <code>DEL</code> appears in a formula
      </h2>
      <p>
        If the Portal cannot determine the type of the focus, it saves the result with <code>DEL</code> as the domain of
        the set of contexts. Dependent expressions may show errors. Correct the domain of the focus in the source
        schema. The OSS recalculates the linked result automatically. Edit or recreate an independent result separately.
      </p>
      <p>
        Choose another focus in the operation parameters before deleting the focus or changing it to an ineligible kind.
        The Portal still rejects edits that introduce new transformation errors.
      </p>
    </>
  );
}
