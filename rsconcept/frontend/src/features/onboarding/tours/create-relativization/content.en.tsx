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
    title: 'Operation passport',
    body: (
      <p>
        Check the suggested title and alias. If the OSS contains blocks, you can select a parent block. Choose “Add
        description” to enter a description. Choose “Create” to open the resulting schema. When editing the operation,
        choose “Save” to recalculate the same schema. Edit terms, definitions and conventions directly in the result.
      </p>
    )
  }
};
