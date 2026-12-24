import { useTx } from '@/i18n';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpConceptRelativizationFr() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.oss.relativization')}</h1>
      <p>
        La <b>relativisation</b> permet de décrire plusieurs situations du même type dans un{' '}
        <LinkTopic text='schéma conceptuel' topic={HelpTopic.CC_SYSTEM} />. Un schéma décrit la composition d’une équipe
        et les employés disponibles. Après relativisation, on peut définir un ensemble d’employés disponibles pour
        chaque équipe.
      </p>
      <h2>Par où commencer</h2>
      <ul>
        <li>
          <b>Schéma autonome.</b> Dans le menu « {tx('tx.general.editing')} » du schéma source, choisissez «{' '}
          {tx('tx.schema.relativization.hint')} ». Les modifications ultérieures de la source ne se répercutent pas sur
          ce schéma.
        </li>
        <li>
          <b>Opération du SOS.</b> Dans le <LinkTopic text='graphe du SOS' topic={HelpTopic.UI_OSS_GRAPH} />, choisissez
          « Ajouter » → « {tx('tx.oss.relativization')} » et sélectionnez le schéma source. Le résultat reste lié à la
          source.
        </li>
      </ul>
      <h2>Comment définir les contextes</h2>
      <ol>
        <li>
          <b>{tx('tx.oss.relativization.target.focus')}.</b> Choisissez « composition de l’équipe ». Un <b>contexte</b>
          correspond à une composition précise. Pour une{' '}
          <LinkTopic text='structure générique' topic={HelpTopic.CC_CONSTITUENTA} />, le contexte est une valeur
          complète. Pour un ensemble de base, il s’agit d’un sous-ensemble de ses éléments.
        </li>
        <li>
          <b>{tx('tx.oss.relativization.context.name')}.</b> Saisissez « équipe ». Le Portail ajoute ce nom aux termes,
          par exemple <i>employés disponibles (contexte « équipe »)</i>.
        </li>
        <li>
          <b>{tx('tx.oss.relativization.excluded')}.</b> Cochez « employés » pour partager une même liste entre les
          équipes. Laissez « employés disponibles » décoché pour préciser un ensemble par équipe. Les concepts exclus
          restent dans le schéma. Décochez un concept pour définir à nouveau ses valeurs par contexte.
        </li>
      </ol>
      <p>
        Vérifiez le titre et l’abréviation dans « {tx('tx.schema.new.short')} » ou « {tx('tx.operation.passport')} ». Si
        le SOS contient des blocs, vous pouvez choisir un bloc parent. Cliquez sur « {tx('tx.lib.description.add')} »
        pour saisir une description, puis sur « {tx('tx.general.create')} » pour ouvrir le résultat.
      </p>
      <h2>Que contient le schéma obtenu ?</h2>
      <p>
        L’<b>ensemble des contextes</b> contient les compositions des équipes. Une <b>relation par contexte</b> associe
        à chaque équipe ses employés disponibles. Seuls les membres de l’équipe peuvent être disponibles. Anna et Boris
        composent la première équipe, Boris et Véra la seconde.
      </p>
      <ul>
        <li>Seule Anna est disponible dans la première équipe. La valeur est un ensemble à un élément.</li>
        <li>Personne n’est disponible dans la seconde. La valeur est l’ensemble vide. Le couple reste obligatoire.</li>
      </ul>
      <p>
        La <b>fonction de dérélativisation</b> reçoit un contexte et une relation, trouve le couple correspondant au
        contexte et renvoie sa deuxième composante. Elle renvoie l’ensemble contenant Anna pour la première équipe et
        l’ensemble vide pour la seconde. Le Portail crée cette fonction lorsqu’une formule en a besoin.
      </p>
      <h2>Quels axiomes le Portail ajoute-t-il ?</h2>
      <p>
        Ouvrez un axiome dans la liste des constituants. La définition textuelle donne la condition et le commentaire
        explique son rôle.
      </p>
      <ul>
        <li>
          <b>Axiome d’existence et d’unicité.</b> Chaque nouvelle relation doit contenir exactement un couple par
          contexte. Si deux employés sont disponibles, ils figurent dans le même ensemble. Deux couples distincts pour
          une équipe sont interdits.
        </li>
        <li>
          <b>Axiome d’admissibilité de la valeur.</b> Si le type ne traduit plus la contrainte initiale, cet axiome la
          vérifie pour chaque contexte. Véra ne peut pas être disponible dans la première équipe, dont elle ne fait pas
          partie. Une contrainte peut aussi porter sur la cible elle-même.
        </li>
        <li>
          <b>Axiome d’admissibilité de la valeur commune.</b> Si vous excluez « employés disponibles », le même ensemble
          doit convenir aux deux équipes. Seul Boris peut en faire partie. L’ensemble vide convient aussi.
        </li>
      </ul>
      <h2>Comment évoluent les formules</h2>
      <p>
        Pour former l’ensemble des contextes, le Portail applique au type de la cible l’opérateur{' '}
        <LinkTopic text='ensemble des parties' topic={HelpTopic.RSL_TYPIFICATION} />. Un terme dépendant devient une
        fonction. Si le corps d’une fonction ou d’un prédicat ou le domaine d’un paramètre dépend du contexte, le
        contexte devient le premier argument. Choisissez d’abord l’équipe, puis un de ses membres. La dépendance des
        valeurs s’arrête aux concepts exclus.
      </p>
      <p>
        Le Portail vérifie les axiomes et les énoncés dépendants dans tous les contextes. Si une autre formule à
        relativiser fait référence à une telle condition, le Portail crée un{' '}
        <b>prédicat de condition dans un contexte</b>
        qui la vérifie dans un seul contexte.
      </p>
      <p>
        Supposons que <code>S1</code> désigne la composition d’une équipe et que <code>T1</code> signifie « l’équipe
        compte au moins deux membres » (<code>card(S1)≥2</code>). L’énoncé <code>T2</code> autorise aussi une équipe
        vide (<code>T1 ∨ S1=∅</code>). Avec <code>S1</code> comme cible, le Portail définit <code>P1</code> par{' '}
        <code>[c∈S1] card(c)≥2</code>. Désormais, <code>T1</code> porte sur toutes les équipes (<code>∀c∈S1 P1[c]</code>
        ). Dans <code>T2</code>, le Portail remplace la référence à <code>T1</code> par <code>P1[c]</code> pour que les
        deux conditions portent sur la même équipe (<code>∀c∈S1 (P1[c] ∨ c=∅)</code>).
      </p>
      <h2>Comment modifier un schéma lié</h2>
      <p>
        Dans le graphe du SOS, faites un clic droit sur le nœud de relativisation et choisissez «{' '}
        {tx('tx.general.edit')} ». Modifiez les paramètres, puis cliquez sur « {tx('tx.general.save')} » pour recalculer
        le même schéma. Vous pouvez modifier les termes, les définitions textuelles et les commentaires dans le
        résultat. Vous pouvez renommer un constituant ou choisir « {tx('tx.schema.order.rename')} » pour tout le schéma.
        Les noms du schéma source restent inchangés. Le recalcul conserve le nom local si le type du constituant reste
        le même.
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
      <h2>
        Si <code>DEL</code> apparaît dans une formule
      </h2>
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
