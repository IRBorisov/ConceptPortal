import { useTx } from '@/i18n';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpConceptRelativizationFr() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.oss.relativization')}</h1>
      <p>
        La relativisation change le point de vue sur une entité individuelle, appelée <b>cible de relativisation</b>. On
        considère cette entité comme une collection d’entités de même nature. Chacune de ces entités donne un contexte
        aux concepts et aux énoncés dépendants.
      </p>
      <p>
        Enregistrez le résultat comme <LinkTopic text='schéma conceptuel' topic={HelpTopic.CC_SYSTEM} /> indépendant ou
        liez-le à la source dans le SOS.
      </p>
      <p>
        Dans le SOS, nommez un contexte, par exemple une équipe. Un contexte est un sous-ensemble pour un ensemble de
        base et une valeur entière pour une structure générique.
      </p>
      <p>
        Pour obtenir l’<b>ensemble des contextes</b>, le Portail applique l’
        <LinkTopic text='opérateur d’ensemble des parties' topic={HelpTopic.RSL_TYPIFICATION} /> au domaine de
        définition de la cible. Les autres <LinkTopic text='concepts non définis' topic={HelpTopic.CC_CONSTITUENTA} />{' '}
        du schéma source peuvent être associés à cet ensemble ou être exclus de la relativisation.
      </p>
      <p>
        Un concept exclu conserve une valeur commune et arrête la propagation sur ce chemin. Les contraintes initiales
        restent applicables. Les nouveaux axiomes imposent un seul couple par contexte dans chaque nouvelle relation. Sa
        valeur peut être vide. Un terme dépendant devient une fonction du contexte. Une fonction ou un prédicat reçoit
        le contexte en premier argument si le corps ou un domaine de paramètre en dépend. Les conditions dépendantes
        valent pour chaque contexte.
      </p>
      <p>
        Dans les <LinkTopic text='définitions formelles' topic={HelpTopic.CC_CONSTITUENTA} />, le Portail utilise une{' '}
        <b>fonction de dérélativisation</b>. Elle extrait d’un constituant relativisé l’unique valeur pour un contexte
        donné.
      </p>
      <h2>Modifier une opération dans un SOS</h2>
      <p>
        Dans le <LinkTopic text='graphe du SOS' topic={HelpTopic.UI_OSS_GRAPH} />, faites un clic droit sur le nœud de
        relativisation et choisissez « {tx('tx.general.edit')} ». La boîte de dialogue affiche le schéma source et les
        paramètres enregistrés de l’opération.
      </p>
      <ul>
        <li>
          Dans « {tx('tx.oss.relativization.target.focus')} », vous pouvez choisir un{' '}
          <LinkTopic text='ensemble de base ou une structure générique' topic={HelpTopic.CC_CONSTITUENTA} />. Renseignez
          le champ obligatoire « {tx('tx.oss.relativization.context.name')} ».
        </li>
        <li>
          Dans « {tx('tx.oss.relativization.excluded')} », sélectionnez les concepts communs à tous les contextes.
        </li>
        <li>
          Le titre et une abréviation disponible sont proposés automatiquement. Vous pouvez les modifier et déplier la
          section suivante pour ajouter une description ou choisir un bloc parent.
        </li>
      </ul>
      <h3>Travailler sur le résultat</h3>
      <p>
        Cliquez sur « Créer » pour ouvrir le schéma obtenu. Lors de la modification, cliquez sur « Enregistrer » pour
        recalculer ce même schéma. Modifiez les termes, les définitions et les conventions dans le résultat.
      </p>
      <p>
        Dans un schéma lié, une bordure en pointillés signale tous les constituants générés par l’opération, y compris
        les axiomes obligatoires. Vous ne pouvez pas les supprimer ni les déplacer manuellement. Ces restrictions ne
        concernent pas les constituants que vous ajoutez vous-même.
      </p>
      <p>
        Lors de la propagation des changements ou de la modification des paramètres, le SOS conserve vos modifications
        sur les constituants qui subsistent. Les autres textes sont recalculés. Pour modifier les expressions formelles
        des constituants hérités ou des artefacts générés, modifiez le schéma source ou les paramètres de
        relativisation. Si la cible est un ensemble de base, la structure des contextes en hérite et la copie de
        l’ensemble est un artefact généré par l’opération.
      </p>
      <p>
        Le Portail rejette une modification du schéma source si elle rend la cible invalide ou introduit une erreur dans
        les définitions ou les types transformés. Avant de supprimer la cible ou de changer son type, choisissez une
        autre cible dans les paramètres de l’opération.
      </p>
    </>
  );
}
