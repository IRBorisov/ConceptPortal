import { useTx } from '@/i18n';

export function HelpLinkConceptsEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.link.title')}</h1>
      <p>
        To record who works on which projects, link employees X1 to projects X2. The new concept is project
        participation. Its value in a model is a set of employee–project pairs.
      </p>
      <h2>Define the relation</h2>
      <p>{tx('tx.link.availability')}</p>
      <ol>
        <li>
          In an editable schema, choose “{tx('tx.general.editing')}” → “{tx('tx.link.repair')}” or use the list or graph
          toolbar. You can preselect two distinct set-valued concepts. If you leave the second one open, the editor
          prefers a different connected component when available.
        </li>
        <li>
          Enter a term such as “Project participation”. The convention states when a pair belongs to the relation, for
          example “The employee belongs to the project team”.
        </li>
        <li>
          In “{tx('tx.lib.defineFormal.structure')}”, choose the factors X1 × X2. Employees are on the left and projects
          on the right. Choosing the opposite factor swaps the two. Changing factors resets the property decisions.
        </li>
      </ol>
      <h2>Read the properties</h2>
      <p>
        The left column describes each employee’s projects (images). The right column describes each project’s team
        (preimages). Enable diagrams to see examples of the selected properties.
      </p>
      <ul>
        <li>
          <b>Uniqueness.</b> On the left, “{tx('tx.link.require')}” means exactly one project per participating
          employee. “{tx('tx.link.forbid')}” means at least two per participant. Choose “{tx('tx.link.free')}” to allow
          both cases.
        </li>
        <li>
          <b>Coverage.</b> Require it on the left for every employee to have a project, or on the right for every
          project to have a team member. Forbidding coverage requires at least one unpaired element on that side.
        </li>
        <li>
          <b>Set comparisons.</b> Require or forbid disjointness, equality, strict inclusion or partial overlap for
          every two distinct participants’ project sets. The right column compares teams of distinct participating
          projects.
        </li>
      </ul>
      <h2>Finish choosing properties</h2>
      <p>
        “{tx('tx.link.open')}” shows unanswered cells with amber outlines. “{tx('tx.link.author')}” shows your answers
        and “{tx('tx.link.derived')}” shows their implications. Select “{tx('tx.link.all')}” to see the whole table.
        Dotted lines with a question mark indicate an unanswered cell.
      </p>
      <p>
        The ⇒ symbol marks a deduction. Hover over it or use Tab to focus it. A tooltip explains the result and a teal
        outline highlights the answers that imply it.
      </p>
      <p>
        “{tx('tx.link.free')}” adds no constraint in the selected cell. <b>{tx('tx.link.remainingFree')}</b> applies
        that answer to every unanswered cell in both columns, including those hidden by a filter. Your answers and their
        implications stay unchanged. You can then edit your answers or preview the axioms.
      </p>
      <h2>Check the axioms</h2>
      <p>
        To assign each employee exactly one project, require uniqueness and coverage on the left. Teams of distinct
        projects must then be disjoint. The editor infers this automatically.
      </p>
      <p>
        Open “{tx('tx.link.preview')}” and check the structure ℬ(X1 × X2), auxiliary concepts, validation statement and
        independent axioms. Return to the form and click “{tx('tx.link.create')}”. Supply the pairs in a model and
        recalculate it. Two projects for one employee violate uniqueness. An employee with no project violates coverage.
      </p>
    </>
  );
}
