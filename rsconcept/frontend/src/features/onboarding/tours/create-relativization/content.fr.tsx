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
        Terminez la visite, puis vérifiez les textes. Ouvrez chaque ligne signalée et vérifiez formule, types, terme,
        définition et convention. Conservez votre texte, acceptez la proposition ou saisissez une autre version.
        Confirmez le tout. Revenez aux paramètres pour changer la cible. Rouvrez l’opération après recalcul pour
        examiner les propositions.
      </p>
    )
  }
};
