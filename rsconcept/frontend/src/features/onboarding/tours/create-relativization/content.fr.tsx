import { type TourStepContent } from '../../models/tour';

export const createRelativizationContentFr: Record<string, TourStepContent> = {
  source: {
    title: 'Schéma source',
    body: (
      <p>
        Dans le graphe du SOS, ouvrez « Ajouter… » → « Relativisation ». L’opération prend un schéma conceptuel associé.
        Le schéma du nœud sélectionné est proposé à l’ouverture.
      </p>
    )
  },
  parameters: {
    title: 'Constituant à relativiser et exclusions',
    body: (
      <p>
        Choisissez un ensemble de base ou une structure générique et indiquez le nom d’un contexte. Dans « Constituants
        exclus », cochez les concepts non définis communs aux contextes.
      </p>
    )
  },
  result: {
    title: 'Titre et résultat',
    body: (
      <p>
        Le titre et une abréviation disponible sont proposés automatiquement. Vous pouvez les modifier et déplier la
        section suivante pour ajouter une description ou choisir un bloc parent. Cliquez sur « Créer » pour ouvrir le
        schéma obtenu. Lors de la modification, cliquez sur « Enregistrer » pour recalculer ce même schéma. Modifiez les
        termes, les définitions et les conventions dans le résultat.
      </p>
    )
  }
};
