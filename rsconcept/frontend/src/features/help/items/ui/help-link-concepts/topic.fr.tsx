import { useTx } from '@/i18n';

export function HelpLinkConceptsFr() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.link.title')}</h1>
      <p>
        Pour indiquer qui participe à quel projet, reliez les salariés X1 aux projets X2. Le nouveau concept est la
        participation aux projets. Sa valeur dans un modèle est un ensemble de couples salarié–projet.
      </p>
      <h2>Définir la relation</h2>
      <p>{tx('tx.link.availability')}</p>
      <ol>
        <li>
          Dans un schéma modifiable, choisissez « {tx('tx.general.editing')} » → « {tx('tx.link.repair')} » ou utilisez
          la barre d’outils de la liste ou du graphe. Vous pouvez sélectionner deux concepts distincts désignant des
          ensembles. Si vous ne choisissez pas le second, le système privilégie une autre composante connexe quand il le
          peut.
        </li>
        <li>
          Saisissez un terme, par exemple « Participation aux projets ». La convention précise quand le couple
          appartient à la relation, par exemple « Le salarié fait partie de l’équipe du projet ».
        </li>
        <li>
          Dans « {tx('tx.lib.defineFormal.structure')} », choisissez les facteurs X1 × X2. Les salariés sont à gauche et
          les projets à droite. Choisir le facteur opposé inverse les deux. Tout changement de facteur réinitialise les
          décisions sur les propriétés.
        </li>
      </ol>
      <h2>Lire les propriétés</h2>
      <p>
        La colonne de gauche décrit les projets de chaque salarié (images). Celle de droite décrit l’équipe de chaque
        projet (images réciproques). Les diagrammes illustrent les propriétés choisies.
      </p>
      <ul>
        <li>
          <b>Unicité.</b> À gauche, « {tx('tx.link.require')} » impose exactement un projet par salarié participant. «{' '}
          {tx('tx.link.forbid')} » impose au moins deux projets par participant. Choisissez « {tx('tx.link.free')} »
          pour autoriser les deux cas.
        </li>
        <li>
          <b>Totalité.</b> À gauche, exigez que chaque salarié participe à un projet au moins. À droite, exigez que
          chaque projet ait au moins un salarié. Interdire la totalité impose au moins un élément sans partenaire du
          côté choisi.
        </li>
        <li>
          <b>Comparaison des ensembles.</b> Pour deux participants distincts quelconques, exigez ou interdisez la
          disjonction, l’égalité, l’inclusion stricte ou le recouvrement partiel de leurs ensembles de projets. À
          droite, comparez les équipes de deux projets distincts ayant des participants.
        </li>
      </ul>
      <h2>Terminer le choix des propriétés</h2>
      <p>
        « {tx('tx.link.open')} » affiche les cases sans réponse encadrées en orange. « {tx('tx.link.author')} » affiche
        vos réponses et « {tx('tx.link.derived')} » leurs conséquences. Cliquez sur « {tx('tx.link.all')} » pour revoir
        tout le tableau. Les pointillés avec un point d’interrogation indiquent une case sans réponse.
      </p>
      <p>
        Le symbole ⇒ indique une déduction. Survolez-la ou utilisez la touche Tab pour la sélectionner. Une infobulle
        explique le résultat et un cadre turquoise indique les réponses dont il découle.
      </p>
      <p>
        « {tx('tx.link.free')} » n’ajoute aucune contrainte dans la case choisie. <b>{tx('tx.link.remainingFree')}</b>
        applique cette réponse à toutes les cases sans réponse des deux colonnes, même celles masquées par un filtre.
        Vos réponses et leurs conséquences restent inchangées. Vous pouvez ensuite modifier vos réponses ou consulter
        les axiomes.
      </p>
      <h2>Vérifier les axiomes</h2>
      <p>
        Pour affecter chaque salarié à exactement un projet, exigez l’unicité et la totalité à gauche. Les équipes de
        projets distincts sont alors disjointes. Le système le déduit automatiquement.
      </p>
      <p>
        Ouvrez « {tx('tx.link.preview')} ». Vérifiez la structure ℬ(X1 × X2), les concepts auxiliaires, l’énoncé de
        contrôle et les axiomes indépendants. Revenez au formulaire et cliquez sur « {tx('tx.link.create')} ». Saisissez
        les couples dans un modèle et relancez le calcul. Deux projets pour un salarié violent l’unicité. Un salarié
        sans projet viole la totalité.
      </p>
    </>
  );
}
