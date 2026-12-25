import { useTx } from '@/i18n';

export function HelpSubstitutionsFr() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.substitution.table')}</h1>
      <p>Chaque paire du tableau indique quel constituant en remplace un autre.</p>
      <p>
        Dans un SC synthétisé, vous pouvez identifier des constituants hérités. S’ils sont arrivés par le même chemin
        d’héritage depuis un même SC source, l’identification s’applique dans ce SC source. Si des copies d’un même
        concept sont arrivées par des branches différentes d’un losange, ou si les constituants viennent de SC
        différents, la paire est ajoutée au tableau d’identification de l’opération de synthèse où ces concepts
        apparaissent ensemble pour la première fois. Vous pouvez ainsi construire le graphe de synthèse sans
        identifications, puis les définir depuis le SC terminal.
      </p>
      <p>
        Si vous identifiez une fonction (F) à une structure générique (S), un avertissement sous le tableau signale la
        différence de classes. Le bouton « Créer » reste disponible dans la boîte de dialogue de synthèse.
      </p>
      <p>
        La table d'identifications impose les contraintes suivantes :
        <ul>
          <li>un constituant ne peut être l'élément supprimé que dans une seule identification</li>
          <li>les constituants supprimés ne peuvent pas être des substituts dans les identifications</li>
          <li>les ensembles de base ne peuvent remplacer que d'autres ensembles de base</li>
          <li>les ensembles constants ne peuvent remplacer que d'autres ensembles constants</li>
          <li>
            lors de l'identification de constituants autres que des ensembles de base et constants, leurs typifications
            doivent coïncider, en tenant compte des autres identifications
          </li>
          <li>les expressions logiques ne peuvent remplacer que d'autres expressions logiques</li>
          <li>
            lors de l'identification de constituants paramétrés, le nombre et les typifications des arguments doivent
            correspondre
          </li>
          <li>après application de la table, il ne doit pas y avoir de cycle logique dans les définitions formelles</li>
        </ul>
      </p>
    </>
  );
}
