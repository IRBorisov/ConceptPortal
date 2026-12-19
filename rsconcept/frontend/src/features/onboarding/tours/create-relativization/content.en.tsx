import { type TourStepContent } from '../../models/tour';

export const createRelativizationContentEn: Record<string, TourStepContent> = {
  source: {
    title: 'Source schema',
    body: (
      <p>
        Open Add… → Relativization in the OSS graph. The operation takes one attached conceptual schema. If one node
        with an attached schema was selected, the dialog preselects it.
      </p>
    )
  },
  parameters: {
    title: 'Relativization target and exclusions',
    body: (
      <p>
        Choose a base set or generic structure and enter a name for a single context. Under “Excluded constituents”,
        mark the undefined concepts shared across contexts.
      </p>
    )
  },
  result: {
    title: 'Title and result',
    body: (
      <p>
        Finish the tour, then choose “Review texts”. Open each flagged row, check its formula and types and clarify the
        term, definition and convention. Keep your wording, accept the suggestion or type another version. Confirm the
        set together. Return to parameters to change the focus. Reopen the operation to review new suggestions after
        recalculation.
      </p>
    )
  }
};
