import { Link } from 'react-router';

import { useTx } from '@/i18n/use-tx';

import { urls } from '@/app';

import { TextURL } from '@/components/control';
import { external_urls } from '@/utils/constants';

export function HelpAPIEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.general.restApi')}</h1>
      <p>The server programmatic interface is a REST API implemented with Django.</p>
      <p>
        Read the interface description <TextURL text='here' href={external_urls.restAPI} />.
      </p>

      <h2>Direct access with an API key</h2>
      <p>Use an API key for scripts and services that call the REST API on behalf of your account.</p>
      <ol>
        <li>
          Open your{' '}
          <Link className='text-primary hover:underline' to={urls.profile}>
            profile
          </Link>{' '}
          and select {tx('tx.agents.tab.keys')}. Set a key name and expiry. Choose{' '}
          {tx('tx.agents.key.accessLevel.read')} to view data or {tx('tx.agents.key.accessLevel.write')} to modify
          objects. Click {tx('tx.agents.key.create')}.
        </li>
        <li>Store the secret securely. Portal displays it once after creating the key.</li>
        <li>
          Send HTTPS requests to <code className='break-all'>{external_urls.restAPI}/api/agents</code> with the header{' '}
          <code>Authorization: Bearer &lt;API_KEY&gt;</code>. Use <code>GET /api/agents/me</code> to check the account,
          permissions, and key expiry.
        </li>
        <li>
          Revoke the key under {tx('tx.agents.tab.keys')} to disconnect an integration or replace a compromised key.
        </li>
      </ol>
      <p>
        The {tx('tx.agents.tab.activity')} tab shows the time, item and outcome of each action. When a request is
        available, select {tx('tx.agents.log.request')} to read it. Select it again to collapse it.
      </p>
      <p>
        Staff can select “{tx('tx.agents.key.unlimited')}” when creating a key. Write access allows staff to edit other
        users’ private schemas. Read-only protection still applies. To restore limits, revoke the key and create a
        standard one.
      </p>

      <h2>Connecting MCP through OAuth</h2>
      <ol>
        <li>
          Add the RSTool workspace URL to an MCP client that supports Streamable HTTP and OAuth, for example{' '}
          <code className='break-all'>https://mcp.acconcept.ru/mcp/work</code>. In <code>/mcp/&lt;workspace&gt;</code>,
          use your workspace name.
        </li>
        <li>
          The client discovers the Portal authorization server. A compatible client registers dynamically and starts
          authorization with PKCE S256. Sign in to Portal in the browser, check the MCP URL, and approve the requested
          permissions.
        </li>
        <li>
          For read access, the client requests <code>portal.read</code>. For write access, the client explicitly
          requests <code>portal.read portal.write</code> and the Portal registration policy must allow writes. Your
          account permissions still govern actions on each object.
        </li>
      </ol>
      <p>
        A read-only access token lasts up to 24 hours. A token with write permission lasts up to one hour. With dynamic
        client registration for <code>authorization_code</code> and <code>refresh_token</code>, a compatible client can
        renew access for up to 30 days after authorization. Portal issues a new refresh token on each renewal, and the
        client replaces the previous token.
      </p>
      <p>
        The client stores tokens securely. It sends the access token to the MCP server and sends the refresh token only
        to the Portal authorization server. Use the{' '}
        <a className='text-primary hover:underline' href={`${external_urls.restAPI}/api/agents/oauth/grants`}>
          Portal MCP access page
        </a>{' '}
        to manage grants. Revoking a connection ends its access and ability to renew it.
      </p>
      <p>
        <TextURL text='Contribute to development' href={external_urls.git_portal} />
      </p>
    </>
  );
}
