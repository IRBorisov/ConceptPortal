import { HelpTopic } from '@/features/help';

import { IconFilterReset, IconFolderEdit, IconSortAsc, IconSubfolders, IconTable } from '@/components/icons';

import { type TourStepContent } from '../../models/tour';
import { TourHelpLink } from '../shared/tour-help-links';

export const libraryIntroContentFr: Record<string, TourStepContent> = {
  welcome: {
    title: 'Bibliothèque',
    body: (
      <>
        <p>
          La <TourHelpLink text='bibliothèque' topic={HelpTopic.UI_LIBRARY} /> permet de parcourir et d&apos;ouvrir les
          schémas conceptuels, modèles et schémas de synthèse opérationnelle (OSS) stockés dans le Portail.
        </p>
        <p>Ce court tour présente les dossiers, la recherche et le tableau des éléments.</p>
      </>
    )
  },
  folders: {
    title: 'Dossiers',
    body: (
      <p>
        Sur petit écran, ouvrez l’explorateur avec le bouton à gauche du titre. Cliquez sur un dossier pour afficher son
        contenu. Ctrl/Cmd+clic copie le chemin. Les icônes indiquent si un dossier contient des éléments ou des
        sous-dossiers.
      </p>
    )
  },
  location: {
    title: 'Emplacement actuel',
    body: (
      <p>
        La barre de chemin montre le dossier actuel. Utilisez <IconFolderEdit className='inline-icon' /> pour modifier
        l&apos;emplacement et déplacer vos schémas (si autorisé) et <IconSubfolders className='inline-icon' /> pour
        inclure ou masquer les éléments des sous-dossiers.
      </p>
    )
  },
  search: {
    title: 'Recherche et filtres',
    body: (
      <>
        <p>
          Choisissez Métadonnées ou Recherche contextuelle. La recherche contextuelle trouve aussi les schémas masqués
          des OSS auxquels vous avez accès. Filtrez par type, rôle ou propriétaire. Le bouton{' '}
          <IconFilterReset className='inline-icon' /> à gauche du champ de recherche efface la requête et les filtres.
        </p>
        <p>
          <IconTable className='inline-icon' /> « Tableau complet », sur la ligne de recherche après le champ, affiche
          toutes les colonnes sur écran étroit. En recherche contextuelle, il remplace les extraits par un tableau que
          vous pouvez trier. Appuyez à nouveau pour revenir aux extraits.
        </p>
      </>
    )
  },
  table: {
    title: 'Tableau des éléments',
    body: (
      <>
        <p>
          Cliquez sur une ligne pour ouvrir un élément. Ctrl/Cmd+clic l&apos;ouvre dans un nouvel onglet. Triez avec les
          en-têtes <IconSortAsc className='inline-icon' />.
        </p>
        <p>
          Le badge en début de ligne indique le type. Une fois connecté, utilisez l’étoile pour ajouter un élément aux
          favoris.
        </p>
      </>
    )
  }
};
