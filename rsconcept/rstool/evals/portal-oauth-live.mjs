import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [python, modules] = process.argv.slice(2);
if (!python) throw new Error('Usage: node portal-oauth-live.mjs <backend-python> [release-node-modules]');
const sdk = modules ? pathToFileURL(resolve(modules, '@modelcontextprotocol/sdk/dist/esm/client') + '/')
  : new URL('../../rstool-mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/', import.meta.url);
const adapter = modules ? pathToFileURL(resolve(modules, '@rsconcept/rstool-mcp/dist/index.js'))
  : new URL('../../rstool-mcp/dist/index.js', import.meta.url);
const { Client } = await import(new URL('index.js', sdk).href);
const { auth, extractWWWAuthenticateParams } = await import(new URL('auth.js', sdk).href);
const { StreamableHTTPClientTransport } = await import(new URL('streamableHttp.js', sdk).href);
const { createPortalMcpOAuth, createRSToolHttpServer, PortalClient, PortalPublisher, PortalVault } =
  await import(adapter.href);

const reservation = createServer().listen(0, '127.0.0.1');
await once(reservation, 'listening');
const port = reservation.address().port;
await new Promise((done, reject) => reservation.close(error => error ? reject(error) : done()));
const origin = `http://127.0.0.1:${port}`;
const callback = new URL('http://127.0.0.1:39871/callback');
const scratchRoot = resolve(tmpdir());
const scratch = await mkdtemp(join(scratchRoot, 'rstool-oauth-'));
const database = join(scratch, 'portal.sqlite3');
const backend = spawn(python, ['-B', fileURLToPath(new URL('./portal-live-fixture.py', import.meta.url)), database, origin],
  { stdio: ['ignore', 'pipe', 'inherit'] });
const backendClosed = once(backend, 'close').catch(() => []);
const lines = createInterface({ input: backend.stdout });
const clients = [];
let mcp;

// Submit the real Portal forms with a private cookie jar and follow the registered callback in-process.
function browser(issuer, account) {
  const cookies = new Map();
  let loggedIn = false;
  async function send(url, form) {
    const headers = { Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; ') };
    let body;
    if (form) {
      headers.Origin = issuer;
      body = new URLSearchParams({ ...form, csrfmiddlewaretoken: cookies.get('csrftoken') });
    }
    const response = await fetch(url, { method: form ? 'POST' : 'GET', redirect: 'manual', headers, body,
      signal: AbortSignal.timeout(8000) });
    for (const cookie of response.headers.getSetCookie()) {
      const value = cookie.split(';')[0];
      const delimiter = value.indexOf('=');
      cookies.set(value.slice(0, delimiter), value.slice(delimiter + 1));
    }
    await response.body?.cancel();
    return response;
  }
  return {
    async approve(url, project) {
      let response = await send(url);
      if (!loggedIn) {
        assert.equal(response.status, 200);
        assert.equal((await send(url, { username: account.username, password: account.password })).status, 302);
        loggedIn = true;
        response = await send(url);
      }
      const reused = response.status === 302;
      if (!reused) {
        assert.equal(response.status, 200);
        response = await send(url, { project, decision: 'allow' });
      }
      assert.equal(response.status, 302);
      const location = new URL(response.headers.get('Location'));
      assert.ok(location.origin === callback.origin && location.pathname === callback.pathname, 'Unexpected OAuth callback');
      return { callback: location.searchParams, reused };
    },
    async revoke(project, resource) {
      assert.equal((await send(issuer + '/api/agents/oauth/grants', { project, resource })).status, 302);
    },
  };
}

async function authorize(workspace, project, issuer, user, scope = 'portal.read') {
  const serverUrl = new URL(origin + '/mcp/' + workspace);
  const challenge = await fetch(serverUrl);
  assert.equal(challenge.status, 401);
  const { resourceMetadataUrl } = extractWWWAuthenticateParams(challenge);
  assert.ok(resourceMetadataUrl, 'MCP did not advertise its protected resource metadata');
  await challenge.body?.cancel();
  let registration, redirect, verifier, tokens;
  let redirects = 0;
  const state = randomBytes(16).toString('hex');
  const provider = {
    redirectUrl: callback, clientMetadata: { client_name: 'RSTool acceptance client',
      redirect_uris: [callback.href], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'] },
    clientInformation: () => registration, saveClientInformation(value) { registration = value; },
    state: () => state,
    tokens: () => tokens, saveTokens(value) { tokens = value; },
    redirectToAuthorization(value) { redirect = value; redirects++; },
    saveCodeVerifier(value) { verifier = value; }, codeVerifier: () => verifier,
  };
  const options = { serverUrl, resourceMetadataUrl, scope };
  assert.equal(await auth(provider, options), 'REDIRECT');
  assert.match(registration.client_id, /^portal-dcr_/);
  assert.deepEqual(registration.grant_types, ['authorization_code', 'refresh_token']);
  assert.equal(redirect.searchParams.get('client_id'), registration.client_id);
  assert.ok(redirect.origin === issuer && redirect.searchParams.get('code_challenge_method') === 'S256',
    'OAuth discovery or PKCE failed');
  redirect.searchParams.set('project', project);
  const reply = await user.approve(redirect, project);
  const code = reply.callback.get('code');
  assert.ok(code && reply.callback.get('state') === state && reply.callback.get('iss') === issuer, 'Unexpected authorization response');
  assert.equal(await auth(provider, { ...options, authorizationCode: code }), 'AUTHORIZED');
  assert.ok(tokens?.access_token, 'The registered client received no access token');
  assert.ok(tokens.refresh_token, 'The registered client received no refresh token');
  assert.equal(tokens.scope, scope);
  assert.equal(tokens.expires_in, scope === 'portal.read' ? 86400 : 3600);
  return { token: tokens.access_token, provider, reused: reply.reused, redirects: () => redirects };
}

async function connect(workspace, credentials) {
  const client = new Client({ name: 'rstool-oauth-fixture', version: '1' });
  const options = typeof credentials === 'string' ? { requestInit: { headers: { Authorization: `Bearer ${credentials}` } } }
    : { authProvider: credentials };
  const transport = new StreamableHTTPClientTransport(new URL(origin + '/mcp/' + workspace), options);
  await client.connect(transport);
  const close = async () => {
    const index = clients.indexOf(close);
    if (index < 0) return;
    clients.splice(index, 1);
    try { await transport.terminateSession(); } catch (error) {
      if (error.code !== 401) throw error;
    } finally { await client.close(); }
  };
  clients.push(close);
  return {
    close,
    async call(name, args = {}, fails = false) {
      const result = await client.callTool({ name, arguments: args });
      assert.equal(!!result.isError, fails, name);
      assert.ok(!/\b(?:rcm_|rcd_|rcp_|rcr_)[A-Za-z0-9_-]{20,}/.test(JSON.stringify(result)), 'Credentials reached the MCP result');
      return fails ? undefined : result.structuredContent ?? JSON.parse(result.content[0].text);
    },
  };
}

async function expireAccess(workspace, token) {
  const db = new DatabaseSync(database);
  try {
    const hash = createHash('sha256').update(token).digest('hex');
    assert.equal(db.prepare("UPDATE agents_agentmcpgrant SET expires_at = '2000-01-01 00:00:00' WHERE token_hash = ?").run(hash).changes, 1);
  } finally { db.close(); }
  const expired = await fetch(`${origin}/mcp/${workspace}`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(expired.status, 401);
  await expired.body?.cancel();
}

try {
  const fixture = await new Promise((accept, reject) => {
    const timeout = setTimeout(() => reject(new Error('Portal fixture did not start')), 55000);
    const fail = error => { clearTimeout(timeout); reject(error); };
    backend.once('error', fail);
    backend.once('exit', () => fail(new Error('Portal fixture exited')));
    lines.on('line', line => {
      const prefix = 'RSTOOL_EVAL_FIXTURE ';
      if (line.startsWith(prefix)) {
        clearTimeout(timeout);
        accept(JSON.parse(line.slice(prefix.length)));
      }
    });
  });
  const { issuer, serviceSecret } = fixture.oauth;
  const fixtureOrigin = 'https://portal.eval.invalid';
  // PortalClient requires an HTTPS origin. Forward only this synthetic host to the loopback fixture.
  const api = new PortalClient(fixtureOrigin, (input, init) => fetch(String(input).replace(fixtureOrigin, issuer), init));
  const publisher = new PortalPublisher(new PortalVault(join(scratch, 'vault'), randomBytes(32)), api);
  mcp = createRSToolHttpServer({
    persistenceDir: join(scratch, 'workspaces'), verifyToken: () => null,
    oauth: createPortalMcpOAuth(issuer, origin, serviceSecret),
    portal: { publisher, publicOrigin: 'https://mcp.eval.invalid', verifyAccountToken: () => null },
  });
  mcp.server.listen(port, '127.0.0.1');
  await once(mcp.server, 'listening');

  const owner = browser(issuer, fixture.accounts.candidate);
  const outsider = browser(issuer, fixture.accounts.baseline);
  const targetId = fixture.accounts.candidate.schema;
  const schema = { kind: 'schema', targetId };
  const first = await authorize('chat-one', 'research', issuer, owner);
  assert.equal(first.reused, false);
  const a = await connect('chat-one', first.token);
  const status = await a.call('portal_connection_status');
  assert.equal(status.authentication, 'oauth');
  assert.equal(status.connected, true);
  assert.equal((await a.call('portal_get_details', schema)).id, targetId);
  assert.equal((await a.call('portal_preflight', { ...schema, audience: 'protected', operation: 'write' })).code,
    'PORTAL_KEY_SCOPE');
  const before = await a.call('portal_get_description', { targetId });
  const description = 'Updated in the OAuth acceptance fixture';
  const edit = { targetId, expectedTimeUpdate: before.time_update, description };
  await a.call('portal_update_description', edit, true);
  assert.deepEqual(await a.call('portal_get_description', { targetId }), before);
  await a.call('apply_schema_patch', { items: [{ alias: 'X1' }] });
  const saved = (await a.call('get_current_session')).sessionId;
  assert.equal(typeof saved, 'string');

  const second = await authorize('chat-two', 'research', issuer, owner);
  assert.equal(second.reused, false);
  assert.equal((await authorize('chat-two', 'research', issuer, owner)).reused, true);
  const b = await connect('chat-two', second.token);
  assert.equal((await b.call('portal_get_details', schema)).id, targetId);
  assert.equal((await b.call('get_current_session'))?.sessionId ?? null, null);
  const wrongAudience = await fetch(origin + '/mcp/chat-two', { headers: { Authorization: `Bearer ${first.token}` } });
  assert.equal(wrongAudience.status, 401);
  await wrongAudience.body?.cancel();

  const foreignToken = (await authorize('foreign', 'research', issuer, outsider)).token;
  const foreign = await connect('foreign', foreignToken);
  await foreign.call('portal_get_details', schema, true);
  const writeScope = 'portal.read portal.write';
  const writer = await authorize('chat-one', 'other', issuer, owner, writeScope);
  const other = await connect('chat-one', writer.provider);
  assert.equal((await other.call('get_current_session'))?.sessionId ?? null, null);
  await other.call('get_session_state', { sessionId: saved }, true);
  assert.equal((await other.call('portal_preflight', { ...schema, audience: 'protected', operation: 'write' })).code, 'OK');
  const initialWriterTokens = writer.provider.tokens();
  await expireAccess('chat-one', writer.token);
  const update = await other.call('portal_update_description', edit);
  const refreshed = writer.provider.tokens();
  assert.ok(refreshed.access_token !== initialWriterTokens.access_token && refreshed.refresh_token !== initialWriterTokens.refresh_token,
    'The MCP client did not rotate both tokens');
  assert.equal(refreshed.scope, writeScope);
  assert.equal(refreshed.expires_in, 3600);
  assert.equal(writer.redirects(), 1, 'The MCP client opened another browser flow during refresh');
  assert.equal(update.description, description);
  assert.notEqual(update.time_update, before.time_update);
  assert.deepEqual(await b.call('portal_get_description', { targetId }), update);

  const source = await other.call('portal_get_details', schema);
  await other.call('import_data', { payload: source, kind: 'portal-details' });
  await other.call('apply_schema_patch', { items: [{ alias: 'X2', term: 'Published fixture object' }] });
  const prepared = await other.call('portal_prepare_publication', { targetId });
  assert.equal(prepared.expectedTimeUpdate, update.time_update);
  await expireAccess('chat-one', refreshed.access_token);
  const published = await other.call('portal_apply_publication', { publicationId: prepared.publicationId, digest: prepared.digest });
  assert.equal(published.verified, true);
  assert.ok((await b.call('portal_get_details', schema)).items.some(item => item.alias === 'X2'));
  assert.equal(writer.redirects(), 1, 'The MCP client opened another browser flow during publication');

  await owner.revoke('research', `${origin}/mcp/chat-one`);
  await assert.rejects(() => a.call('portal_get_details', schema), error => error.code === 401);
  const revokedRefresh = await fetch(`${issuer}/api/agents/oauth/token`, { method: 'POST', body: new URLSearchParams({
    grant_type: 'refresh_token', client_id: first.provider.clientInformation().client_id,
    refresh_token: first.provider.tokens().refresh_token, resource: `${origin}/mcp/chat-one`,
  }) });
  assert.equal(revokedRefresh.status, 400);
  assert.deepEqual(await revokedRefresh.json(), { error: 'invalid_grant' });
  assert.equal((await b.call('portal_get_details', schema)).id, targetId);
  assert.equal((await other.call('portal_get_details', schema)).id, targetId);
  await a.close();

  await expireAccess('chat-two', second.token);

  const renewed = await authorize('chat-one', 'research', issuer, owner);
  assert.equal(renewed.reused, false);
  const connectionUrl = `${origin}/mcp/chat-one/connection`;
  const renewalHeaders = { Authorization: `Bearer ${renewed.token}` };
  const lease = await fetch(connectionUrl, { headers: renewalHeaders });
  assert.equal(lease.status, 200);
  assert.equal((await lease.json()).state, 'connected');
  const etag = lease.headers.get('ETag');
  assert.ok(etag, 'The previous idle transport has no revision');
  const released = await fetch(connectionUrl, { method: 'DELETE', headers: { ...renewalHeaders, 'If-Match': etag } });
  assert.equal(released.status, 204);
  const resumed = await connect('chat-one', renewed.token);
  assert.equal((await resumed.call('get_current_session')).sessionId, saved);
  assert.equal((await resumed.call('portal_get_details', schema)).id, targetId);
  console.log(JSON.stringify({ discovery: true, dynamicRegistration: true, pkce: true, consentScopedToResource: true,
    readOnlyWriteDenied: true, readTokenSeconds: 86400, writeTokenSeconds: 3600, automaticRefresh: true,
    writeAndReadback: true, preparedPublicationSurvivesRefresh: true, separateChats: true, accountAndProjectIsolation: true,
    resourceRevocation: true, refreshRevocation: true, expiry: true, resumedSession: true }));
} finally {
  try {
    await Promise.allSettled([...clients].map(close => close()));
    await mcp?.close();
  } finally {
    lines.close();
    backend.kill();
    await backendClosed;
    const resolvedScratch = resolve(scratch);
    assert.equal(dirname(resolvedScratch), scratchRoot);
    assert.ok(resolvedScratch.startsWith(join(scratchRoot, 'rstool-oauth-')));
    await rm(resolvedScratch, { recursive: true, force: true });
  }
}
