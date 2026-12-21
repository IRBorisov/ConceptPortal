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
        <LinkTopic text='opérateur d’ensemble des parties' topic={HelpTopic.RSL_TYPIFICATION} /> au type de la cible.
        Les autres <LinkTopic text='concepts non définis' topic={HelpTopic.CC_CONSTITUENTA} /> du schéma source peuvent
        être associés à cet ensemble ou être exclus de la relativisation.
      </p>
      <p>
        Un concept exclu conserve une valeur commune et arrête la propagation sur ce chemin. Si le domaine d’une
        structure générique exclue dépend du contexte, le Portail ajoute un axiome qui vérifie la contrainte initiale
        dans chaque contexte. Supposons que les personnes disponibles doivent faire partie de l’équipe. Si vous excluez
        les « personnes disponibles » de la relativisation, chacune doit faire partie de toutes les équipes.
      </p>
      <p>
        Le Portail ajoute un axiome d’unicité pour chaque nouvelle relation. À chaque contexte doit correspondre un seul
        couple de la forme (contexte, valeur). Si la valeur est un ensemble, l’unicité porte sur l’ensemble tout entier.
        Par exemple, plusieurs personnes peuvent être disponibles pour une équipe. Si personne n’est disponible, le
        couple doit tout de même figurer dans la relation, avec l’ensemble vide comme valeur.
      </p>
      <p>
        Un terme dépendant devient une fonction du contexte. Une fonction ou un prédicat reçoit le contexte en premier
        argument si le corps ou un domaine de paramètre en dépend. Choisissez les arguments dans l’ordre de déclaration.
        Par exemple, choisissez d’abord une équipe, puis un membre de cette équipe. Les conditions dépendantes valent
        pour chaque contexte.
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
        Quand vous ajoutez un constituant au schéma source, le Portail place son successeur après celui du constituant
        précédent. Les modifications et les suppressions préservent l’ordre relatif des autres constituants. Si les
        dépendances formelles l’exigent, le Portail déplace les constituants après ceux auxquels ils font référence.
        Cette règle vaut aussi pour les constituants que vous avez ajoutés au résultat.
      </p>
      <p>
        Lors de la propagation des changements ou de la modification des paramètres, le SOS conserve vos modifications
        sur les constituants qui subsistent. Les autres textes sont recalculés. Pour modifier les expressions formelles
        des constituants hérités ou des artefacts générés, modifiez le schéma source ou les paramètres de
        relativisation. Si la cible est un ensemble de base, la structure des contextes en hérite et la copie de
        l’ensemble est un artefact généré par l’opération.
      </p>
      <p>
        Si le Portail ne peut pas déterminer le type de la cible, il enregistre le résultat avec <code>DEL</code> comme
        domaine de définition de l’ensemble des contextes. Les expressions dépendantes peuvent afficher des erreurs.
        Corrigez le domaine de la cible dans le schéma source. Le SOS recalcule automatiquement le résultat lié. Pour un
        résultat indépendant, corrigez-le séparément ou recréez-le.
      </p>
      <p>
        Avant de supprimer la cible ou de lui attribuer un type non admissible, choisissez une autre cible dans les
        paramètres de l’opération. Le Portail rejette toujours les modifications qui introduisent de nouvelles erreurs
        de transformation.
      </p>
    </>
  );
}
