import { Link } from 'react-router';

import { useTx } from '@/i18n/use-tx';

import { urls } from '@/app';

import { TextURL } from '@/components/control';
import { external_urls } from '@/utils/constants';

export function HelpAPIFr() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.general.restApi')}</h1>
      <p>L&apos;interface programmatique du serveur est une API REST implémentée avec Django.</p>
      <p>
        Consultez la description de l&apos;interface <TextURL text='ici' href={external_urls.restAPI} />.
      </p>

      <h2>Accès direct avec une clé API</h2>
      <p>Utilisez une clé API pour les scripts et services qui appellent l&apos;API REST au nom de votre compte.</p>
      <ol>
        <li>
          Ouvrez votre{' '}
          <Link className='text-primary hover:underline' to={urls.profile}>
            profil
          </Link>{' '}
          et sélectionnez « {tx('tx.agents.tab.keys')} ». Définissez le nom et la date d&apos;expiration de la clé.
          Choisissez « {tx('tx.agents.key.accessLevel.read')} » pour consulter les données ou «{' '}
          {tx('tx.agents.key.accessLevel.write')} » pour modifier des objets. Cliquez sur « {tx('tx.agents.key.create')}{' '}
          ».
        </li>
        <li>
          Conservez le secret dans un espace sécurisé. Le Portail l&apos;affiche une seule fois après la création de la
          clé.
        </li>
        <li>
          Envoyez les requêtes HTTPS à <code className='break-all'>{external_urls.restAPI}/api/agents</code> avec
          l&apos;en-tête <code>Authorization: Bearer &lt;API_KEY&gt;</code>. La requête <code>GET /api/agents/me</code>{' '}
          indique le compte, les autorisations et la date d&apos;expiration de la clé.
        </li>
        <li>
          Révoquez la clé dans l&apos;onglet « {tx('tx.agents.tab.keys')} » pour déconnecter une intégration ou
          remplacer une clé compromise.
        </li>
      </ol>
      <p>
        L’onglet « {tx('tx.agents.tab.activity')} » indique l’heure, l’objet et le résultat de chaque opération. Si la
        requête est disponible, cliquez sur « {tx('tx.agents.log.request')} » pour la lire. Cliquez à nouveau pour la
        masquer.
      </p>
      <p>
        Les administrateurs peuvent choisir « {tx('tx.agents.key.unlimited')} » à la création de la clé. Avec le droit
        d’écriture, ils peuvent modifier les schémas privés des autres utilisateurs. La lecture seule reste prioritaire.
        Pour rétablir les limites, révoquez la clé et créez une clé standard.
      </p>

      <h2>Connexion MCP par OAuth</h2>
      <ol>
        <li>
          Ajoutez l&apos;URL de l&apos;espace de travail RSTool à un client MCP compatible avec Streamable HTTP et
          OAuth, par exemple <code className='break-all'>https://mcp.acconcept.ru/mcp/work</code>. Dans{' '}
          <code>/mcp/&lt;workspace&gt;</code>, indiquez le nom de votre espace de travail.
        </li>
        <li>
          Le client découvre le serveur d&apos;autorisation du Portail. Un client compatible s&apos;enregistre
          dynamiquement et lance l&apos;autorisation avec PKCE S256. Connectez-vous au Portail dans le navigateur,
          vérifiez l&apos;URL MCP et acceptez les autorisations demandées.
        </li>
        <li>
          Pour la lecture, le client demande <code>portal.read</code>. Pour l&apos;écriture, il demande explicitement{' '}
          <code>portal.read portal.write</code> et la politique d&apos;enregistrement du Portail doit autoriser
          l&apos;écriture. Les droits de votre compte s&apos;appliquent à chaque objet.
        </li>
      </ol>
      <p>
        Un jeton d&apos;accès en lecture seule est valable jusqu&apos;à 24 heures. Un jeton avec droit d&apos;écriture
        est valable jusqu&apos;à une heure. Avec l&apos;enregistrement dynamique pour <code>authorization_code</code> et{' '}
        <code>refresh_token</code>, un client compatible peut renouveler l&apos;accès pendant les 30 jours suivant
        l&apos;autorisation. Le Portail émet un nouveau jeton de renouvellement à chaque renouvellement et le client
        remplace le précédent.
      </p>
      <p>
        Le client conserve les jetons dans un espace sécurisé. Il envoie le jeton d&apos;accès au serveur MCP et réserve
        le jeton de renouvellement au serveur d&apos;autorisation du Portail. La{' '}
        <a className='text-primary hover:underline' href={`${external_urls.restAPI}/api/agents/oauth/grants`}>
          page des accès MCP au Portail
        </a>{' '}
        permet de gérer les autorisations. La révocation met fin à l&apos;accès de la connexion choisie et à son
        renouvellement.
      </p>
      <p>
        <TextURL text='Participer au développement' href={external_urls.git_portal} />
      </p>
    </>
  );
}
