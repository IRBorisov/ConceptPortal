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
        The title and an available alias are filled in automatically. You can edit them and expand the section below to
        add a description or select a parent block. Choose “Create” to open the resulting schema. When editing the
        operation, choose “Save” to recalculate the same schema. Edit terms, definitions and conventions directly in the
        result.
      </p>
    )
  }
};
