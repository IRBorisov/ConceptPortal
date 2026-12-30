import { useTx } from '@/i18n/use-tx';

import {
  IconDownload,
  IconFilterReset,
  IconFolder,
  IconFolderClosed,
  IconFolderEdit,
  IconFolderEmpty,
  IconFolderOpened,
  IconOSS,
  IconRSModel,
  IconSortAsc,
  IconSortDesc,
  IconSubfolders,
  IconTable,
  IconText
} from '@/components/icons';
import { isMac } from '@/utils/utils';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpLibraryFr() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.lib.library')}</h1>
      <p>
        Connectez-vous pour ajouter des éléments aux favoris avec l’étoile. La liste des éléments récents contient les
        30 derniers éléments ouverts. Les deux listes sont disponibles sur tous vos appareils.
      </p>
      <ul>
        <li>
          <span className='text-accent-green-foreground'>vert </span> indique les{' '}
          <IconOSS size='1rem' className='inline-icon' />{' '}
          <LinkTopic text='schémas opérationnels de synthèse' topic={HelpTopic.CC_OSS} />
        </li>
        <li>
          <span className='text-accent-orange-foreground'>orange </span> indique les{' '}
          <IconRSModel size='1rem' className='inline-icon' />{' '}
          <LinkTopic text='modèles conceptuels' topic={HelpTopic.CC_RSMODEL} />
        </li>
        <li>
          <kbd>clic</kbd> sur une ligne pour ouvrir l'éditeur de schéma
        </li>
        <li>
          <kbd>{isMac() ? 'Cmd + clic' : 'Ctrl + clic'}</kbd> sur une ligne ouvre le schéma dans un nouvel onglet
        </li>
        <li>
          Le menu Filtre permet de choisir un type, votre rôle ou les éléments masqués. Vous pouvez aussi filtrer par
          propriétaire.
        </li>
        <li>
          <IconFilterReset className='inline-icon' /> à gauche du champ de recherche efface la requête et réinitialise
          les filtres
        </li>
        <li>
          <IconSortAsc className='inline-icon' />
          <IconSortDesc className='inline-icon' /> tri par clic sur l'en-tête de colonne
        </li>
        <li>
          <IconDownload className='inline-icon' /> exporter le tableau dans un fichier
        </li>
      </ul>

      <h2>{tx('tx.general.search')}</h2>
      <p>
        Sélectionnez un résultat de recherche contextuelle pour lire un extrait. Cliquez sur Ouvrir pour accéder à
        l’éditeur.
      </p>
      <ul>
        <li>mode Métadonnées — recherche par abréviation, titre et description de l'élément de bibliothèque</li>
        <li>
          mode Recherche contextuelle — recherche dans les schémas, modèles et OSS : termes, définitions, commentaires,
          opérations et blocs. Les résultats incluent les schémas masqués liés à un OSS si vous avez accès au schéma et
          à l’OSS.
        </li>
        <li>
          <IconText className='inline-icon' /> dans le champ de recherche contextuelle permet de choisir les champs à
          explorer. Tous les champs sont sélectionnés par défaut.
        </li>
      </ul>

      <h2>
        <IconTable className='inline-icon' /> {tx('tx.lib.search.fullTable')}
      </h2>
      <p>
        Le bouton se trouve sur la ligne de recherche, après le champ de recherche. Il change la présentation des
        résultats et conserve la requête et les filtres.
      </p>
      <p>
        Sur un écran étroit, appuyez dessus pour afficher l’abréviation, le propriétaire et la date de mise à jour dans
        des colonnes distinctes. Faites défiler le tableau horizontalement si nécessaire. Appuyez à nouveau pour revenir
        à la vue compacte.
      </p>
      <p>
        Sur grand écran, le bouton apparaît lorsque la recherche contextuelle donne des résultats. Utilisez-le pour
        comparer les résultats dans un tableau et les trier, par exemple par date de mise à jour. Appuyez à nouveau pour
        retrouver les extraits.
      </p>

      <h2>{tx('tx.lib.location.explorer')}</h2>
      <ul>
        <li>
          <kbd>clic</kbd> sur un dossier pour développer l'arborescence
        </li>
        <li>
          <kbd>clic</kbd> sur une ligne pour afficher ses schémas à droite
        </li>
        <li>
          <kbd>
            {isMac()
              ? 'Cmd + clic sur un dossier copie son chemin dans le presse-papiers'
              : 'Ctrl + clic sur un dossier copie son chemin dans le presse-papiers'}
          </kbd>
        </li>
        <li>
          <kbd>clic</kbd> sur l'icône pour replier/développer les éléments imbriqués
        </li>
        <li>
          en mode administrateur, les dossiers personnels (<kbd>U</kbd>) sont regroupés par propriétaire ; sélectionner
          un utilisateur ou son dossier filtre aussi le tableau par ce propriétaire
        </li>
        <li>
          <IconFolderEdit className='inline-icon' /> renommer le dossier sélectionné
        </li>
        <li>
          <IconSubfolders className='inline-icon' /> schémas dans les sous-dossiers
        </li>
        <li>
          <IconFolderEmpty className='inline-icon text-foreground' /> dossier sans schémas
        </li>
        <li>
          <IconFolderEmpty className='inline-icon' /> dossier avec sous-dossiers sans schémas
        </li>
        <li>
          <IconFolder className='inline-icon' /> dossier sans sous-dossiers
        </li>
        <li>
          <IconFolderClosed className='inline-icon' /> dossier avec sous-dossiers et schémas
        </li>
        <li>
          <IconFolderOpened className='inline-icon icon-green' /> dossier développé
        </li>
      </ul>
    </>
  );
}
