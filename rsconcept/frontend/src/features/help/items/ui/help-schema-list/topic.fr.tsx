import { useTx } from '@/i18n';

import { Divider } from '@/components/container';
import {
  IconAlias,
  IconClone,
  IconDestroy,
  IconDownload,
  IconMoveDown,
  IconMoveUp,
  IconNewItem,
  IconOpenList,
  IconOSS,
  IconReset
} from '@/components/icons';

import { InfoCstStatus } from '../../../components/info-cst-status';
import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpSchemaListFr() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.schema.list')}</h1>
      <p>
        En mode édition d’un schéma disjoint, vous pouvez sélectionner un concept ou deux concepts de composantes
        différentes et cliquer sur <b>{tx('tx.link.repair')}</b>. Chaque liste présente les concepts de sa composante.
        S’il y a plus de deux composantes, choisissez d’abord les deux composantes. Après toutes les réponses, ouvrez «{' '}
        {tx('tx.link.preview')} » pour vérifier la relation, les concepts auxiliaires et les axiomes. Fermez l’aperçu
        pour revenir aux réponses. Saisissez un terme et une convention et cliquez sur « {tx('tx.link.create')} » pour
        enregistrer.
      </p>
      <p>
        Dans chaque onglet, choisissez « {tx('tx.general.editing')} » → « {tx('tx.link.repair')} ». Définissez les
        contraintes utiles, puis cliquez sur « {tx('tx.link.remainingFree')} ».
      </p>
      <ul>
        <li>
          <IconAlias className='inline-icon' />
          Les constituants possèdent un <LinkTopic text='Nom' topic={HelpTopic.CC_CONSTITUENTA} /> unique
        </li>
        <li>le survol d'un nom affiche ses attributs</li>
        <li>
          une bordure en pointillés signale les constituants <LinkTopic text='hérités' topic={HelpTopic.CC_OSS} /> ou
          générés par <LinkTopic text='relativisation' topic={HelpTopic.CC_RELATIVIZATION} /> dans un SOS. Vous ne
          pouvez pas les supprimer directement du résultat
        </li>
      </ul>

      <h2>{tx('tx.general.controls')}</h2>
      <ul>
        <li>
          <IconOSS className='inline-icon' /> accéder au <LinkTopic text='SOS' topic={HelpTopic.CC_OSS} /> associé
        </li>
        <li>
          <IconReset className='inline-icon' /> désélectionner : <kbd>ESC</kbd>
        </li>
        <li>glisser une ligne – réordonner</li>
        <li>
          <kbd>Ctrl + glisser</kbd> – cloner à la position d'insertion (marqueur vert)
        </li>
        <li>
          <kbd>Clic</kbd> – sélectionner une ligne
        </li>
        <li>
          <kbd>Shift + clic</kbd> – étendre la sélection
        </li>

        <li>
          <kbd>Alt + clic</kbd> – Éditeur
        </li>
        <li>
          <kbd>Double clic</kbd> – Éditeur
        </li>
        <li>
          <IconMoveUp className='inline-icon' />
          <IconMoveDown className='inline-icon' /> <kbd>Alt + Haut/Bas</kbd> – déplacer la sélection
        </li>

        <li>
          <IconClone className='inline-icon icon-green' /> cloner la sélection : <kbd>Alt + V</kbd>
        </li>
        <li>
          <IconNewItem className='inline-icon icon-green' /> nouveau constituant : <kbd>Alt + `</kbd>
        </li>
        <li>
          <IconOpenList className='inline-icon icon-green' /> ajout rapide : <kbd>Alt + 1-6,W,E</kbd>
        </li>
        <li>
          <IconDestroy className='inline-icon icon-red' /> supprimer la sélection : <kbd>Delete</kbd>
        </li>
        <li>
          <IconDownload className='inline-icon' /> exporter le tableau dans un fichier
        </li>
      </ul>

      <Divider margins='my-2' />

      <InfoCstStatus title='Statuts' />
    </>
  );
}
