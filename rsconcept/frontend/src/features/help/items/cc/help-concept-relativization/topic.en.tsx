import { useTx } from '@/i18n';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpConceptRelativizationEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.oss.relativization')}</h1>
      <p>
        Relativization changes the perspective on an individual entity, the <b>relativization focus</b>. It treats the
        entity as a collection of entities of the same kind. Each member of the collection provides a context for
        dependent concepts and statements.
      </p>
      <p>
        Save the result as an independent <LinkTopic text='conceptual schema' topic={HelpTopic.CC_SYSTEM} /> or link it
        to the source in the OSS.
      </p>
      <p>
        In an OSS, name a single context, such as a shift. A context is a subset for a base set and one whole value for
        a generic structure.
      </p>
      <p>
        The Portal applies an outer <LinkTopic text='power-set operator' topic={HelpTopic.RSL_TYPIFICATION} /> to the
        focus’s domain to form the <b>set of contexts</b>. Other{' '}
        <LinkTopic text='undefined concepts' topic={HelpTopic.CC_CONSTITUENTA} /> in the source schema can be related to
        this set or excluded from relativization.
      </p>
      <p>
        An excluded concept has one shared value and stops propagation along that path. Original constraints still
        apply. New axioms require exactly one pair per context in each new relation. An empty set can be a value. A
        dependent term becomes a function of the context. A function or predicate takes a new first argument when its
        body or a parameter domain depends on the context. Dependent conditions apply in every context.
      </p>
      <p>
        In <LinkTopic text='formal definitions' topic={HelpTopic.CC_CONSTITUENTA} />, the Portal uses a helper function
        called a <b>derelativizer</b>. It extracts the unique value for a given context from a relativized constituent.
      </p>
      <h2>Editing an operation in an OSS</h2>
      <p>
        On the <LinkTopic text='OSS graph' topic={HelpTopic.UI_OSS_GRAPH} />, right-click the relativization node and
        choose “{tx('tx.general.edit')}”. The dialog shows the source schema and the saved operation parameters.
      </p>
      <ul>
        <li>
          In “{tx('tx.oss.relativization.target.focus')}”, you can choose a{' '}
          <LinkTopic text='base set or generic structure' topic={HelpTopic.CC_CONSTITUENTA} />. Fill in the required “
          {tx('tx.oss.relativization.review.context.name')}” field.
        </li>
        <li>Under “{tx('tx.oss.relativization.excluded')}”, select concepts shared by all contexts.</li>
        <li>
          Under “{tx('tx.oss.relativization.result')}”, enter a title and an alias that is unique within the OSS. You
          can also change the description and choose a parent block if the OSS has blocks.
        </li>
      </ul>
      <h3>Working with the result</h3>
      <p>
        Choose “Review texts”. Open each flagged kernel row, check its formula and types and clarify the term,
        definition and convention. Keep your wording, accept the suggestion or type another version. Confirm the set
        together. Return to parameters to change the focus. Reopen the operation to review new suggestions after
        recalculation.
      </p>
      <p>
        When changes propagate or parameters change, the OSS preserves your edits to surviving constituents. Other texts
        are recalculated. To change formal expressions of inherited constituents or generated artifacts, edit the source
        schema or the relativization parameters. When the focus is a base set, the context structure inherits from it
        and the copy of the base set is a generated artifact.
      </p>
      <p>
        The Portal rejects a source schema edit if it makes the focus invalid or introduces an error in the transformed
        definitions or types. Before deleting the focus or changing its type, choose another focus in the operation
        parameters.
      </p>
    </>
  );
}
