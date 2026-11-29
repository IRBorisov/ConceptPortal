import { expect, it } from 'vitest';

import { createPortalMcpOAuth } from './mcp-oauth';

it.each([
  { scopes: ['read'], seconds: 86400, allowed: true },
  { scopes: ['read', 'write'], seconds: 3600, allowed: true },
  { scopes: ['read'], seconds: 86460, allowed: false },
  { scopes: ['read', 'write'], seconds: 86400, allowed: false },
  { scopes: ['read'], seconds: -1, allowed: false },
])('validates expiry $seconds for $scopes', async ({ scopes, seconds, allowed }) => {
  const issuer = 'https://issuer.example';
  const origin = 'https://mcp.example';
  const oauth = createPortalMcpOAuth(issuer, origin, 's'.repeat(32), async () => Response.json({
    active: true, iss: issuer, aud: `${origin}/mcp/session`, sub: 'portal:7', project_id: 'research',
    exp: Math.floor(Date.now() / 1000) + seconds, scopes, grant_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    portal_account_id: 7, portal_username: 'Alice', portal_token: null,
  }));

  const identity = await oauth.verify(`rcm_${'x'.repeat(43)}`, 'session');
  expect(identity !== null).toBe(allowed);
});
