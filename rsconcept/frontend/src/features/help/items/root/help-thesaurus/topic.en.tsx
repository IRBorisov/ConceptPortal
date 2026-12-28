import { useTx } from '@/i18n';

import {
  IconAxiomFalse,
  IconChild,
  IconConceptBlock,
  IconConsolidation,
  IconCrucial,
  IconCstAxiom,
  IconCstBaseSet,
  IconCstConstSet,
  IconCstFunction,
  IconCstNominal,
  IconCstPredicate,
  IconCstStatement,
  IconCstStructured,
  IconCstTerm,
  IconDownload,
  IconEmptyTerm,
  IconGraphCollapse,
  IconGraphExpand,
  IconGraphInputs,
  IconGraphOutputs,
  IconNotCalculated,
  IconOSS,
  IconPredecessor,
  IconReference,
  IconRelativization,
  IconRSForm,
  IconRSFormImported,
  IconRSFormOwned,
  IconRSModel,
  IconStatusError,
  IconStatusIncalculable,
  IconStatusOK,
  IconStatusProperty,
  IconStatusUnknown,
  IconSynthesis
} from '@/components/icons';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpThesaurusEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.lang.thesaurus')}</h1>
      <p>
        This section lists the main terms and definitions used on the Portal. Terms are grouped by key entities. More on
        how terms relate appears in other help sections via hyperlinks. Graphical markers (icons and colors) used to
        identify entities visually are also indicated.
      </p>

      <h2>{tx('tx.schema')}</h2>
      <p>
        <IconRSForm className='inline-icon' />
        {'\u2009'}
        <LinkTopic text='Conceptual scheme' topic={HelpTopic.CC_SYSTEM} /> (<i>definition system, DS</i>) — the set of
        concepts and assertions together with the relations among them given by definitions.
      </p>
      <p>
        Explication of a DS is presenting the conceptual scheme in a chosen description language (a set of syntactic
        constructs and rules for building definitions).
      </p>
      <p>
        RS explication of a DS is explication using <LinkTopic text='RSLang' topic={HelpTopic.RSLANG} />.
      </p>
      <p>
        Term graph — a directed graph whose nodes are DS constituents; edges follow when one constituent&apos;s name
        occurs in another&apos;s definition.
      </p>

      <p>
        DS core — undefined concepts, axioms, and derived concepts needed to state axioms. Remaining constituents form
        the DS body.
      </p>

      <ul>
        DS types relative to OSS operations:
        <li>
          <IconRSForm className='inline-icon' />
          {'\u2009'}Free DS — not tied to an OSS operation.
        </li>
        <li>
          <IconRSFormOwned className='inline-icon' />
          {'\u2009'}Owned DS of this OSS — attached to an operation with the same owner and location as this OSS.
        </li>
        <li>
          <IconRSFormImported className='inline-icon' />
          {'\u2009'}External DS of this OSS — attached to an operation whose owner or location differs from the OSS
          attributes.
        </li>
      </ul>

      <h2>{tx('tx.cst')}</h2>
      <p>
        Constituent — a part of the DS that is either a separate concept, a concept construction pattern, or an
        assertion linking introduced concepts.{' '}
        <LinkTopic text='Constituent attributes' topic={HelpTopic.CC_CONSTITUENTA} /> in RS explication are Term,
        Convention, Typing (Structure), Formal definition, Text definition, Comment.
      </p>
      <p>
        <IconCrucial className='inline-icon' /> A crucial constituent marks substantively important constituents.
        Crucial constituents are highlighted visually and used in filtering.
      </p>

      <br />

      <ul>
        <b>Classification by kind of formal definition</b>
        <li>Undefined concept has no definition and is fixed by convention and axioms.</li>
        <li>
          Derived concept (<i>definable concept</i>) has a formal definition.
        </li>
        <li>An assertion is given by a logical expression.</li>
        <li>A template contains a free parameter in its definition.</li>
      </ul>

      <br />

      <ul>
        <b>Constituent types</b>
        <li>
          <IconCstNominal className='inline-icon' />
          {'\u2009'}Nominal (N#) — a domain entity without a crisp definition, used for associative grouping of
          constituents and preliminary fixation of substantive relations.
        </li>
        <li>
          <IconCstBaseSet className='inline-icon' />
          {'\u2009'}Base set (X#) — undefined concept represented as a set of distinguishable elements.
        </li>
        <li>
          <IconCstConstSet className='inline-icon' />
          {'\u2009'}Constant set (C#) — undefined concept modeled by a set-theory term that supports formal operations
          on its elements.
        </li>
        <li>
          <IconCstStructured className='inline-icon' />
          {'\u2009'}Genus structure (S#) — undefined concept with structure over base and constant sets. Content is
          shaped by the <LinkTopic text='typing relation' topic={HelpTopic.RSL_TYPIFICATION} />, axioms, and convention.
        </li>
        <li>
          <IconCstAxiom className='inline-icon' />
          {'\u2009'}Axiom (A#) — an assertion constraining undefined concepts and derived terms. Every axiom must
          evaluate to true for the scheme to be a theory of the domain.
        </li>
        <li>
          <IconCstTerm className='inline-icon' />
          {'\u2009'}Term (D#) — a derived concept.
        </li>
        <li>
          <IconCstFunction className='inline-icon' />
          {'\u2009'}Term function (F#) — parameterized derived concept with a functional relation between arguments and
          result.
        </li>
        <li>
          <IconCstPredicate className='inline-icon' />
          {'\u2009'}Predicate function (P#) — derived concept acting as a logical expression testing arguments against a
          condition.
        </li>
        <li>
          <IconCstStatement className='inline-icon' />
          {'\u2009'}Statement (T#) — a materially significant assertion that may be true or false depending on
          interpretation of undefined concepts.
        </li>
      </ul>

      <br />

      <ul>
        <b>Relations by occurrence in definitions</b>
        <li>
          <IconGraphOutputs className='inline-icon' />
          {'\u2009'}Consumers — use the constituent in their definitions.
        </li>
        <li>
          <IconGraphInputs className='inline-icon' />
          {'\u2009'}Suppliers — mentioned in this constituent&apos;s definition.
        </li>
        <li>
          <IconGraphExpand className='inline-icon' />
          {'\u2009'}Dependents — consumers, directly or transitively.
        </li>
        <li>
          <IconGraphCollapse className='inline-icon' />
          {'\u2009'}Influencers — suppliers, directly or transitively.
        </li>
      </ul>

      <br />

      <ul>
        <b>Closely related notions</b>
        <li>
          Generating expression — formal definition based on a single external constituent without adding new content.
        </li>
        <li>Base of this concept — the concept the generating expression rests on.</li>
        <li>Generated concept — defined via a generating expression based on another concept.</li>
      </ul>

      <br />

      <ul>
        <b>Definition correctness statuses</b>
        <li>
          <IconStatusUnknown className='inline-icon' />
          {'\u2009'}unchecked — the definition still needs review.
        </li>
        <li>
          <IconStatusOK className='inline-icon' />
          {'\u2009'}correct — the definition checks out.
        </li>
        <li>
          <IconStatusError className='inline-icon' />
          {'\u2009'}erroneous — an error was found.
        </li>
        <li>
          <IconStatusProperty className='inline-icon' />
          {'\u2009'}non-measurable — specifies a non-computable set for which membership can still be tested;
        </li>
        <li>
          <IconStatusIncalculable className='inline-icon' />
          {'\u2009'}incalculable — the definition cannot be interpreted directly;
        </li>
      </ul>

      <br />

      <ul>
        <b>Constituent identification</b>
        <li>Identified constituents — stand in an identification relation.</li>
        <li>Removed — constituent slated for removal.</li>
        <li>Replacing — constituent whose designation replaces the removed one.</li>
      </ul>

      <br />

      <ul>
        <b>Constituent inheritance (within an OSS)</b>
        <li>
          <IconChild className='inline-icon' />
          {'\u2009'}Inherited constituent — obtained from another DS.
        </li>
        <li>
          <IconPredecessor className='inline-icon' />
          {'\u2009'}Own — not inherited.
        </li>
        <li>
          <IconPredecessor className='inline-icon' />
          {'\u2009'}Source — own constituent of which the current one is a direct or indirect descendant.
        </li>
      </ul>

      <h2>Constituent analysis</h2>
      <p>An added constituent is a constituent introduced directly in a synthesis result.</p>
      <p>
        The analysis uses references in formal definitions, even when an expression contains errors. Manual types add no
        links. Inheritance links and identifications in the OSS determine the origins of inherited constituents.
      </p>
      <ul>
        <li>
          <b>{tx('tx.placement.support')}</b> — The members of the schema core referenced directly or indirectly by a
          definition. Its chain also includes intermediate concepts. For D2 = card(D1) with D1 = X1×X1 the chain
          contains X1, D1 and D2. If D1 is outside the core, only X1 supports D2.
        </li>
        <li>
          <b>{tx('tx.placement.first')}</b> — A schema where the entire chain can be defined and no predecessor in the
          synthesis graph can express it. Several such schemas may exist.
        </li>
        <li>
          <b>{tx('tx.placement.sources')}</b> — A set of input schemas sufficient for the entire chain, including the
          required identifications. Removing any member makes the set insufficient.
        </li>
        <li>
          <b>{tx('tx.placement.lateLong')}</b> — A predecessor of the schema where the constituent was introduced can
          already express the entire chain.
        </li>
        <li>
          <b>{tx('tx.placement.timely')}</b> — In the current graph, the chain first becomes expressible where the
          constituent was introduced.
        </li>
        <li>
          <b>{tx('tx.placement.fullLong')}</b> — The definition requires every input schema in this branch and cannot be
          expressed earlier.
        </li>
        <li>
          <b>{tx('tx.placement.orderLong')}</b> — A different valid synthesis order could combine the required sources
          earlier. This can also apply to a constituent introduced late.
        </li>
        <li>
          <b>{tx('tx.placement.brief.copies')}</b> — The definition uses distinct copies of one schema that were not
          identified with each other. Their inheritance paths must be distinguished to compare sources.
        </li>
        <li>
          <b>{tx('tx.placement.connectivity')}</b> — Primitive concepts X, C and S belong to the same component if
          formal links connect them in either direction. Hidden nodes count too.
        </li>
        <li>
          <b>{tx('tx.placement.defect')}</b> — Primitive concepts fall into two or more components.
        </li>
      </ul>
      <p>
        <LinkTopic text='Term graph' topic={HelpTopic.UI_GRAPH_TERM} /> ·{' '}
        <LinkTopic text='OSS sidebar' topic={HelpTopic.UI_OSS_SIDEBAR} />
      </p>

      <h2>{tx('tx.oss.relativization')}</h2>
      <p>
        <IconRelativization className='inline-icon' />
        {'\u2009'}
        <LinkTopic text='Relativization' topic={HelpTopic.CC_RELATIVIZATION} /> – a transformation of a conceptual
        schema that lets you assign values and check conditions separately for each context.
      </p>
      <ul>
        <li>
          <b>Relativization focus</b> – the selected base set or generic structure in the source schema.
        </li>
        <li>
          <b>Context</b> – a subset of the selected base set or one complete value of the selected generic structure.
        </li>
        <li>
          <b>Name for a single context</b> – a name added to terms, such as “shift”.
        </li>
        <li>
          <b>Set of contexts (context axis)</b> – the generic structure in the result that holds the contexts under
          consideration.
        </li>
        <li>
          <b>Excluded constituent</b> – an undefined concept with one value shared by all contexts.
        </li>
        <li>
          <b>Relation by context</b> – a set of (context, value) pairs.
        </li>
        <li>
          <b>Existence and uniqueness axiom</b> – requires exactly one pair per context in the relation.
        </li>
        <li>
          <b>Value constraint axiom</b> – checks the original constraint on a generic structure’s value in each context.
        </li>
        <li>
          <b>Shared value constraint axiom</b> – checks that the same value of an excluded generic structure is valid in
          every context.
        </li>
        <li>
          <b>Derelativizer</b> – a helper function that takes a context and a relation and returns the unique value for
          that context.
        </li>
        <li>
          <b>Context-specific condition predicate</b> – checks whether the original axiom or statement holds in one
          context. The Portal creates it when another formula being relativized refers to that condition.
        </li>
      </ul>

      <h2>{tx('tx.oss')}</h2>
      <p>
        <IconOSS className='inline-icon' />
        {'\u2009'}
        <LinkTopic text='Operational synthesis scheme' topic={HelpTopic.CC_OSS} /> (OSS) — a system of operations over
        conceptual schemes.
      </p>
      <p>
        Synthesis graph — a directed graph whose vertices are operations and edges are dependencies on operation
        outputs.
      </p>
      <p>
        <IconConceptBlock className='inline-icon' />
        {'\u2009'}
        <LinkTopic text='Conceptual block' topic={HelpTopic.CC_STRUCTURING} /> — a nominally demarcated part of the
        domain that bounds how conceptual schemes in the OSS are attributed to aspects of the domain.
      </p>

      <p>Operation — a distinguished part of the OSS that defines how to obtain a DS within the OSS.</p>
      <p>
        <IconReference className='inline-icon' />
        {'\u2009'}Replica — duplicates the graphical view of some operation&apos;s result to shorten links between
        vertices.
      </p>
      <p>
        <IconConsolidation className='inline-icon' />
        {'\u2009'}Diamond synthesis — an operation using DSs that share ancestors.
      </p>

      <ul>
        <b>Operation types in the OSS</b>
        <li>
          <IconReference className='inline-icon' />
          {'\u2009'}replicating another operation&apos;s result.
        </li>
        <li>
          <IconDownload className='inline-icon' />
          {'\u2009'}loading a DS from the library.
        </li>
        <li>
          <IconSynthesis className='inline-icon' />
          {'\u2009'}synthesizing conceptual schemes.
        </li>
        <li>
          <LinkTopic text='relativizing a conceptual schema' topic={HelpTopic.CC_RELATIVIZATION} />.
        </li>
      </ul>

      <h2>{tx('tx.model')}</h2>
      <p>
        <IconRSModel className='inline-icon' />
        {'\u2009'}
        <LinkTopic text='Conceptual model' topic={HelpTopic.CC_RSMODEL} /> is an interpretation of a{' '}
        <LinkTopic text='conceptual scheme' topic={HelpTopic.CC_SYSTEM} /> in which interpretable constituents are
        assigned concrete values. It shows how base sets are populated, how structural values are built, and whether
        axioms hold.
      </p>
      <p>
        Interpretation assigns a value to a constituent in the model. For base and constant sets and genus structures,
        interpretation is entered by the user; for axioms, terms, and statements it may be computed from the formal
        definition using values already fixed.
      </p>
      <p>
        <IconAxiomFalse className='inline-icon' />
        {'\u2009'}Violated axiom — an axiom whose interpretation in this model is FALSE. Such a model does not fully
        satisfy the axiom system.
      </p>
      <p>
        <IconNotCalculated className='inline-icon' />
        {'\u2009'}Incalculable constituents — constituents whose expressions drive exponential growth in computational
        resources when evaluated.
      </p>
      <p>
        <IconEmptyTerm className='inline-icon' />
        {'\u2009'}Empty terms — terms whose current value is the empty set. Terms used for control and decision-making
        should not be empty.
      </p>
    </>
  );
}
