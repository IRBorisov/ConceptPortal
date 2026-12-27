import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, expect, it, vi } from 'vitest';

import packageInfo from '../package.json' with { type: 'json' };
import { createBearerIdentityVerifier, createBearerTokenVerifier } from './http-auth';
import { createRSToolHttpServer, type RSToolHttpServerOptions } from './http-server';
import { createPortalMcpOAuth } from './mcp-oauth';
import { PortalClient } from '@rsconcept/rstool/portal';
import { PortalCreations } from './portal-creations';
import { PortalPublisher } from './portal-publisher';
import { PortalVault } from './portal-vault';

const ALICE = 'a'.repeat(40),
  BOB = 'b'.repeat(40);
const ACCOUNT_ALICE = 'c'.repeat(40),
  ACCOUNT_BOB = 'd'.repeat(40);
const KEY = 'rcp_12345678_' + 'portal-secret'.repeat(4);
const READ_KEY = 'rcp_87654321_' + 'read-only'.repeat(4);
const PROJECT_A = 'e'.repeat(40), PROJECT_B = 'f'.repeat(40), PROJECT_OTHER_USER = 'g'.repeat(40);
const ORIGIN = 'https://mcp.example';
const cleanup: Array<() => Promise<void> | void> = [];

it('publishes the current session from MCP after the conversation already has permission', async () => {
  const app = await start();
  await app.account('connection', 'PUT', { key: KEY });
  const missing = await app.client.callTool({ name: 'portal_publish_schema', arguments: { targetId: 1 } });
  expect(missing.structuredContent).toMatchObject({ error: { code: 'NO_CURRENT_SESSION' } });
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(0);
  await app.client.callTool({ name: 'apply_schema_patch', arguments: { items: [
    { alias: 'X1', term: 'Objects' },
    { alias: 'D1', definitionFormal: 'X1', convention: 'Preserve the source expression.' },
  ] } });
  const catalog = await app.client.listTools();
  const tool = catalog.tools.find(item => item.name === 'portal_publish_schema');
  expect(tool?.inputSchema.properties).toEqual({ targetId: { type: 'integer', minimum: 1 } });
  expect(tool?.inputSchema.additionalProperties).toBe(false);
  const rejected = await app.client.callTool({ name: 'portal_publish_schema', arguments: { targetId: 1, approved: true } });
  expect(rejected.isError).toBe(true);
  expect(JSON.stringify(rejected)).not.toContain(KEY);
  const published = await app.client.callTool({ name: 'portal_publish_schema', arguments: { targetId: 1 } });
  expect(published.isError).not.toBe(true);
  expect(published.structuredContent).toMatchObject({
    targetId: 1, verified: true, beforeCount: 0, afterCount: 2, version: 1,
    changes: { added: ['X1', 'D1'], removed: [], changed: [] },
  });
  expect(JSON.stringify(published)).not.toContain(KEY);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(1);
  await app.transport.terminateSession();
  expect(await app.publisher.getDescription('alice', 1)).toMatchObject({ time_update: '2026-11-06T02:00:00Z' });
});

it('prepares a schema with errors using only targetId and still requires independent human approval', async () => {
  const app = await start();
  await app.account('connection', 'PUT', { key: KEY });
  const comment = 'Preserve the source expression and this explanation without repairing its theory.';
  await app.client.callTool({ name: 'apply_schema_patch', arguments: { items: [
    { alias: 'X1', term: 'Objects' },
    { alias: 'D1', definitionFormal: 'X1', convention: comment },
    { alias: 'D2', definitionFormal: 'X1' },
  ] } });
  const diagnostics = await app.client.callTool({ name: 'list_diagnostics', arguments: {} });
  expect(JSON.stringify(diagnostics)).toContain('schemaFormalDuplicate');
  const catalog = await app.client.listTools();
  expect(catalog.tools.some(t => /approve|confirm/.test(t.name))).toBe(false);
  expect(catalog.tools.find(t => t.name === 'portal_prepare_publication')?.inputSchema.properties).toEqual({ targetId: { type: 'integer', minimum: 1 } });
  const prepared = await app.client.callTool({ name: 'portal_prepare_publication', arguments: { targetId: 1 } });
  expect(prepared.isError).not.toBe(true);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(0);
  const [proposal] = await (await app.account('publications')).json() as Array<{ id: string; digest: string }>;
  expect((await app.account(`publications/${proposal.id}/confirm`, 'POST', { digest: proposal.digest })).status).toBe(200);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(1);
  expect(await app.client.callTool({ name: 'list_diagnostics', arguments: {} })).toEqual(diagnostics);
});
afterEach(async () => {
  for (const action of cleanup.splice(0).reverse()) await action();
});

it('checks access, refuses stale prepared source and recovers the committed publication in another chat', async () => {
  const app = await start();
  const chat = await app.connect(PROJECT_A, 'prepared-chat');
  const other = await app.connect(PROJECT_A, 'recovery-chat');
  const call = (name: string, args: Record<string, unknown>) => chat.client.callTool({ name, arguments: args });
  const args = { operation: 'publish', kind: 'schema', targetId: 1, audience: 'protected' };
  expect((await call('portal_preflight', args)).structuredContent).toMatchObject({ code: 'PORTAL_NOT_CONNECTED' });
  await app.account('connection?project=research-a', 'PUT', { key: READ_KEY });
  expect((await call('portal_preflight', args)).structuredContent).toMatchObject({ code: 'PORTAL_KEY_SCOPE' });
  await app.account('connection?project=research-a', 'PUT', { key: KEY });
  expect((await call('portal_preflight', args)).structuredContent).toMatchObject({ code: 'OK', stage: 'target' });
  await call('apply_schema_patch', { items: [{ alias: 'X1' }] });
  const prepare = async () => {
    const reply = await call('portal_prepare_publication', { targetId: 1 });
    expect(reply.structuredContent).toMatchObject({ expectedTimeUpdate: '2026-11-06T01:00:00Z', sourceDigest: expect.any(String) });
    const { publicationId, digest } = reply.structuredContent as { publicationId: string; digest: string };
    return { publicationId, digest };
  };
  const stale = await prepare();
  await call('apply_schema_patch', { items: [{ alias: 'X2' }] });
  expect((await call('portal_apply_publication', stale)).isError).toBe(true);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(0);
  const agreed = await prepare();
  const original = app.remote.getMockImplementation()!;
  app.remote.mockImplementation(async (input, init) => {
    const response = await original(input, init);
    if (String(input).endsWith('/publish')) throw new Error('Lost response');
    return response;
  });
  expect((await call('portal_apply_publication', agreed)).isError).toBe(true);
  await chat.transport.terminateSession();
  const status = await other.client.callTool({ name: 'portal_get_publication_status', arguments: { publicationId: agreed.publicationId } });
  expect(status.structuredContent).toMatchObject({ state: 'published', verified: true, targetId: 1, version: 1 });
  const foreign = await app.connect(PROJECT_B, 'foreign-recovery');
  expect((await foreign.client.callTool({ name: 'portal_get_publication_status', arguments: { publicationId: agreed.publicationId } })).isError).toBe(true);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(1);
}, 15_000);

it('keeps MCP sessions after OAuth delegation revocation and resumes after reauthorization', async () => {
  const issuer = 'https://portal-api.example';
  const mcpToken = 'rcm_' + 't'.repeat(43);
  const renewedToken = 'rcm_' + 'n'.repeat(43);
  const portalToken = 'rcd_' + 'd'.repeat(32) + '_' + 'e'.repeat(64);
  const renewedPortalToken = 'rcd_' + 'f'.repeat(32) + '_' + '9'.repeat(64);
  const serviceSecret = 'service-test-only'.repeat(3);
  let revoked = false;
  let expired = false;
  const oauth = createPortalMcpOAuth(issuer, ORIGIN, serviceSecret, (async (_url, init) => {
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${serviceSecret}`);
    const data = init?.body as URLSearchParams;
    const token = data.get('token');
    const isRenewed = token === renewedToken;
    if ((!isRenewed && (token !== mcpToken || expired)) || data.get('resource') !== `${ORIGIN}/mcp/oauth-chat`)
      return Response.json({ active: false });
    return Response.json({ active: true, iss: issuer, aud: data.get('resource'), sub: 'portal:7', project_id: 'research-a',
      exp: Math.ceil(Date.now() / 1000) + 300, scopes: ['read'],
      grant_id: isRenewed ? 'bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee' : 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      portal_account_id: 7, portal_username: 'Alice', portal_token: isRenewed ? renewedPortalToken : revoked ? null : portalToken });
  }) as typeof fetch);
  const app = await start(true, { oauth });
  const challenge = await fetch(`${app.url}/mcp/oauth-chat`);
  expect(challenge.headers.get('WWW-Authenticate')).toContain('/.well-known/oauth-protected-resource/mcp/oauth-chat');
  expect(challenge.headers.get('WWW-Authenticate')).toContain('scope="portal.read"');
  expect(await (await fetch(`${app.url}/.well-known/oauth-protected-resource/mcp/oauth-chat`)).json())
    .toMatchObject({ resource: `${ORIGIN}/mcp/oauth-chat`, authorization_servers: [issuer], scopes_supported: ['portal.read'] });
  const { client } = await app.connect(mcpToken, 'oauth-chat');
  const args = { kind: 'schema', targetId: 1 };
  const opened = await client.callTool({ name: 'portal_get_details', arguments: args });
  expect(opened.structuredContent).toMatchObject({ id: 1 });
  expect(JSON.stringify(opened)).not.toContain(portalToken);
  await client.callTool({ name: 'apply_schema_patch', arguments: { items: [{ alias: 'X1' }] } });
  revoked = true;
  expect((await client.callTool({ name: 'portal_get_details', arguments: args })).isError).toBe(true);
  const current = (await client.callTool({ name: 'get_current_session' })).structuredContent;
  expect(current).toMatchObject({ sessionId: expect.any(String) });
  const wrong = await fetch(`${app.url}/mcp/another-chat`, { headers: { Authorization: `Bearer ${mcpToken}` } });
  expect(wrong.status).toBe(401);
  expired = true;
  const management = `${app.url}/mcp/oauth-chat/connection`;
  expect((await fetch(management, { headers: { Authorization: `Bearer ${mcpToken}` } })).status).toBe(401);
  const auth = { Authorization: `Bearer ${renewedToken}` };
  const snapshot = await fetch(management, { headers: auth });
  expect(await snapshot.json()).toMatchObject({ state: 'connected', busy: false });
  expect((await fetch(management, { method: 'DELETE', headers: { ...auth, 'If-Match': snapshot.headers.get('ETag')! } })).status).toBe(204);
  const resumed = await app.connect(renewedToken, 'oauth-chat');
  expect((await resumed.client.callTool({ name: 'get_current_session' })).structuredContent).toEqual(current);
  expect((await resumed.client.callTool({ name: 'portal_get_details', arguments: args })).structuredContent).toMatchObject({ id: 1 });
}, 15_000);

it('creates schema, model and OSS over authenticated MCP without allocating a local session', async () => {
  const app = await start();
  await app.account('connection', 'PUT', { key: KEY });
  const before = await app.client.callTool({ name: 'get_current_session', arguments: {} });
  const args = { title: 'Demo', alias: 'DEMO', description: 'Source annotations',
    location: '/U/Дипломы/DEMO001', accessPolicy: 'private' };
  for (const [index, kind] of ['schema', 'model', 'oss'].entries()) {
    const input = { ...args, requestId: `create-demo-${kind}`, ...(kind === 'model' ? { schemaId: 100 } : {}) };
    const result = await app.client.callTool({ name: `portal_create_${kind}`, arguments: input });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ targetId: 100 + index, kind, verified: true });
    expect(JSON.stringify(result)).not.toContain(KEY);
    const replay = await app.client.callTool({ name: `portal_create_${kind}`, arguments: input });
    expect(replay.structuredContent).toMatchObject({ targetId: 100 + index });
    const status = await app.client.callTool({ name: 'portal_get_creation_status', arguments: { requestId: input.requestId } });
    expect(status.structuredContent).toMatchObject({ state: 'created', targetId: 100 + index });
    const details = await app.client.callTool({ name: 'portal_get_details', arguments: { kind, targetId: 100 + index } });
    expect(details.structuredContent).toMatchObject({ id: 100 + index, location: args.location });
  }
  const search = await app.client.callTool({ name: 'portal_search_library', arguments: { query: 'Demo', location: args.location } });
  expect(search.structuredContent).toMatchObject({ ids: [100, 101, 102], complete: true });
  expect(app.remote.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(3);
  expect(await app.client.callTool({ name: 'get_current_session', arguments: {} })).toEqual(before);
  for (const extra of [{ key: KEY }, { subject: 'bob' }, { owner: 123 }, { schema: {} }]) {
    const result = await app.client.callTool({ name: 'portal_create_schema', arguments: { ...args, requestId: 'invalid-creation', ...extra } });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain(KEY);
  }
});

it('appends and updates own constituents with revision checks and preserves inheritance', async () => {
  const app = await start();
  const revision = '2026-11-19T00:00:00.000Z';
  const schemas = [1, 2].map(id => ({
    id, time_update: revision, items: [{ id: id * 10, alias: 'X1', cst_type: 'basic', term_raw: 'Objects' }],
    inheritance: id === 1 ? [] : [{ child: 20, child_source: 2, parent: 10, parent_source: 1 }],
  }));
  const writes: string[] = [];
  let mismatch = false;
  let conflict = false;
  app.remote.mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    const headers = new Headers(options?.headers);
    expect(headers.get('Authorization')).toBe(`Bearer ${KEY}`);
    if (url.pathname === '/api/agents/me') return Response.json({ id: 7, username: 'Alice' });
    const match = /\/rsforms\/(\d+)\/(details|constituents)(?:\/(\d+))?$/.exec(url.pathname)!;
    const schema = schemas.find(row => row.id === Number(match[1]))!;
    if (match[2] === 'details') {
      return Response.json(mismatch && writes.length === 5
        ? { ...schema, items: schema.items.slice(0, -1) } : schema);
    }
    expect(headers.get('X-Expected-Time-Update')).toBe(schema.time_update);
    expect(options?.redirect).toBe('error');
    writes.push(`${options?.method} ${url.pathname}`);
    if (conflict) return Response.json({}, { status: 409 });
    schema.time_update = new Date(Date.parse(revision) + writes.length).toISOString();
    const body = JSON.parse(String(options?.body));
    if (options?.method === 'POST') {
      const item = { id: schema.id * 10 + schema.items.length, ...body };
      schema.items.push(item);
      return Response.json({ new_cst: item, schema }, { status: 201 });
    }
    const item = schema.items.find(row => row.id === Number(match[3]));
    Object.assign(item!, body.item_data);
    return Response.json(schema);
  });
  await app.account('connection', 'PUT', { key: KEY });
  const current = await app.client.callTool({ name: 'get_current_session', arguments: {} });
  const use = (action: string, fields: Record<string, unknown>, id = 2, expectedTimeUpdate = schemas[id - 1].time_update) =>
    app.client.callTool({ name: `portal_${action}_constituent`, arguments: { targetId: id, expectedTimeUpdate, ...fields } });
  const term = { alias: 'D1', cst_type: 'term', definition_formal: 'X1', term_raw: 'Measure' };
  for (const id of [1, 2]) {
    const created = await use('create', { item_data: term }, id);
    expect(created.structuredContent).toMatchObject({ verified: true, targetId: id, constituentId: id * 10 + 1, item: term });
    expect(JSON.stringify(created)).not.toContain(KEY);
    const updated = await use('update', { constituentId: id * 10 + 1, item_data: { term_raw: '' } }, id);
    expect(updated.structuredContent).toMatchObject({ verified: true, item: { ...term, term_raw: '' } });
  }
  const edit = { constituentId: 21, item_data: { term_raw: 'Revised' } };
  expect((await use('update', { ...edit, constituentId: 20 })).structuredContent)
    .toMatchObject({ error: { message: expect.stringContaining('inherited') } });
  expect((await use('update', { ...edit, constituentId: 11 })).isError).toBe(true);
  expect((await use('update', { ...edit, constituentId: '21' })).isError).toBe(true);
  expect((await use('update', { ...edit, key: KEY })).isError).toBe(true);
  expect((await use('update', edit, 2, revision)).isError).toBe(true);
  expect((await use('create', { item_data: term })).isError).toBe(true);
  expect(writes).toEqual([
    'POST /api/agents/rsforms/1/constituents', 'PATCH /api/agents/rsforms/1/constituents/11',
    'POST /api/agents/rsforms/2/constituents', 'PATCH /api/agents/rsforms/2/constituents/21',
  ]);
  mismatch = true;
  const unverified = await use('update', edit);
  expect(unverified.structuredContent).toMatchObject({ error: { message: expect.stringContaining('verification failed') } });
  expect(writes).toHaveLength(5);
  mismatch = false;
  conflict = true;
  expect((await use('update', edit)).structuredContent).toMatchObject({ error: { message: expect.stringContaining('Portal schema changed') } });
  expect(writes).toHaveLength(6);
  expect(await app.client.callTool({ name: 'get_current_session', arguments: {} })).toEqual(current);
});

it('builds and edits an OSS with the personal key, revision guards and operation readback', async () => {
  const app = await start();
  const ossId = 42;
  const initialRevision = '2026-11-19T00:00:00.000Z';
  const graph = { id: ossId, time_update: initialRevision,
    operations: [] as Array<Record<string, any>>, arguments: [] as Array<{ operation: number; argument: number }>,
    substitutions: [] as Array<{ operation: number; original: number; substitution: number }> };
  const writes: Array<{ route: string; method: string | undefined; payload: unknown }> = [];
  let conflict = false;
  let loseReadback = false;
  let readbackPending = false;
  app.remote.mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    expect(url.origin).toBe('https://portal-api.example');
    const headers = new Headers(options?.headers);
    expect(headers.get('Authorization')).toBe(`Bearer ${KEY}`);
    if (url.pathname === '/api/agents/me') return Response.json({ id: 7, username: 'Alice' });
    if (url.pathname === `/api/agents/oss/${ossId}/details`) {
      if (readbackPending) {
        readbackPending = false;
        return Response.json({ ...graph, arguments: [] });
      }
      return Response.json(graph);
    }
    expect(url.pathname.startsWith(`/api/agents/oss/${ossId}/`)).toBe(true);
    expect(options?.redirect).toBe('error');
    expect(headers.get('X-Expected-Time-Update')).toBe(graph.time_update);
    const route = url.pathname.split('/').at(-1)!;
    const payload = JSON.parse(String(options?.body));
    writes.push({ route, method: options?.method, payload });
    if (conflict) return Response.json({}, { status: 409 });
    graph.time_update = new Date(Date.parse(initialRevision) + writes.length).toISOString();
    const creating = ['create-schema', 'import-schema', 'create-synthesis'].includes(route);
    const operationId = creating ? graph.operations.length + 1 : payload.target;
    if (creating) graph.operations.push({ ...payload.item_data, id: operationId,
      operation_type: route === 'create-synthesis' ? 'synthesis' : 'input',
      result: route === 'import-schema' && !payload.clone_source ? payload.source : 100 + operationId });
    else if (route === 'update-operation') Object.assign(graph.operations[operationId - 1], payload.item_data);
    if (payload.arguments) graph.arguments = payload.arguments.map((argument: number) => ({ operation: operationId, argument }));
    if (payload.substitutions) graph.substitutions = payload.substitutions.map((row: object) => ({ operation: operationId, ...row }));
    readbackPending = loseReadback;
    return creating ? Response.json({ new_operation: operationId, oss: graph }, { status: 201 }) : Response.json(graph);
  });
  expect(app.client.getServerVersion()?.version).toBe(packageInfo.version);
  const call = (name: string, fields: Record<string, unknown>, expectedTimeUpdate = graph.time_update) =>
    app.client.callTool({ name: `portal_oss_${name}`, arguments: { targetId: ossId, expectedTimeUpdate, ...fields } });
  expect((await call('create_schema', { item_data: {} })).isError).toBe(true);
  expect(app.remote.mock.calls).toHaveLength(0);
  await app.account('connection', 'PUT', { key: KEY });
  const catalog = (await app.client.listTools()).tools.filter(tool => tool.name.startsWith('portal_oss_'));
  expect(catalog.map(tool => tool.name).sort()).toEqual(['portal_oss_create_schema', 'portal_oss_create_synthesis',
    'portal_oss_execute_operation', 'portal_oss_import_schema', 'portal_oss_update_operation']);
  expect(catalog.every(tool => tool.inputSchema.additionalProperties === false)).toBe(true);
  const current = await app.client.callTool({ name: 'get_current_session', arguments: {} });
  const input = { alias: 'A', title: 'Local argument', parent: null };
  const imported = { item_data: { alias: 'B' }, source: 77, clone_source: false };
  const synthesis = { item_data: { alias: 'AB' }, arguments: [1, 2], substitutions: [{ original: 15, substitution: 16 }] };
  const update = { target: 3, item_data: { title: 'Revised' }, arguments: [2, 1] };
  expect((await call('create_schema', { item_data: input })).structuredContent).toMatchObject({ operationId: 1, resultId: 101, verified: true });
  expect((await call('import_schema', imported)).structuredContent).toMatchObject({ operationId: 2, resultId: 77, verified: true });
  expect((await call('create_synthesis', synthesis)).structuredContent).toMatchObject({ operationId: 3, resultId: 103, verified: true });
  expect((await call('update_operation', update)).structuredContent).toMatchObject({ operationId: 3, verified: true });
  const executed = await call('execute_operation', { target: 3 });
  expect(executed.structuredContent).toMatchObject({ targetId: ossId, operationId: 3, resultId: 103,
    time_update: graph.time_update, verified: true, oss: graph });
  expect(JSON.stringify(executed)).not.toContain(KEY);
  expect(writes).toEqual([
    { route: 'create-schema', method: 'POST', payload: { item_data: input } },
    { route: 'import-schema', method: 'POST', payload: imported },
    { route: 'create-synthesis', method: 'POST', payload: synthesis },
    { route: 'update-operation', method: 'PATCH', payload: update },
    { route: 'execute-operation', method: 'POST', payload: { target: 3 } },
  ]);
  expect((await call('execute_operation', { target: 3 }, initialRevision)).structuredContent).toMatchObject({
    error: { message: expect.stringContaining('Portal OSS changed') },
  });
  expect((await call('execute_operation', { target: 3, key: KEY })).isError).toBe(true);
  const requestsBeforeInvalidTargets = app.remote.mock.calls.length;
  for (const target of ['3', 0, -1, 3.5, Number.MAX_SAFE_INTEGER + 1]) {
    for (const [name, fields] of [['update_operation', { ...update, target }], ['execute_operation', { target }]] as const) {
      expect((await call(name, fields)).structuredContent).toMatchObject({
        error: { message: 'A positive, safe integer operation ID is required' },
      });
    }
  }
  expect(app.remote.mock.calls).toHaveLength(requestsBeforeInvalidTargets);
  expect(writes).toHaveLength(5);
  conflict = true;
  expect((await call('execute_operation', { target: 3 })).structuredContent).toMatchObject({
    error: { message: expect.stringContaining('Portal OSS changed') },
  });
  expect(writes).toHaveLength(6);
  conflict = false;
  loseReadback = true;
  expect((await call('execute_operation', { target: 3 })).structuredContent).toMatchObject({
    error: { message: expect.stringContaining('Portal OSS verification failed') },
  });
  expect(writes).toHaveLength(7);
  expect(await app.client.callTool({ name: 'get_current_session', arguments: {} })).toEqual(current);
});

/** Exercise both protocols against a real loopback listener; only Portal itself is a stub. */
async function start(portalEnabled = true, policy: Pick<RSToolHttpServerOptions, 'sessionRetentionMs' | 'sessionCleanupIntervalMs' | 'requestTimeoutMs' | 'oauth'> = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'portal-http-test-'));
  cleanup.push(() => {
    const relative = path.relative(path.resolve(os.tmpdir()), path.resolve(directory));
    if (relative.startsWith('..') || !relative.startsWith('portal-http-test-')) throw new Error('Unsafe cleanup');
    fs.rmSync(directory, { recursive: true, force: true });
  });
  let current: Record<string, any> = {
    id: 1,
    title: 'Before',
    alias: 'OLD',
    description: '',
    owner: 7,
    location: '/U/Project',
    access_policy: 'private',
    items: [],
    attribution: [],
    time_update: '2026-11-06T01:00:00Z',
  };
  const created = new Map<number, Record<string, unknown>>();
  const receipts = new Map<string, Record<string, unknown>>();
  const remote = vi.fn<typeof fetch>(async (input, options) => {
    const authorization = (options!.headers as Record<string, string>).Authorization;
    if (authorization === `Bearer ${READ_KEY}`) {
      if (String(input).endsWith('/me')) return Response.json({ id: 7, username: 'Alice', scopes: ['read'], expires_at: null });
      expect(options?.method).toBe('GET');
    } else if (authorization) expect(authorization === `Bearer ${KEY}` || authorization.startsWith('Bearer rcd_')).toBe(true);
    if (String(input).endsWith('/me')) return Response.json({ id: 7, username: 'Alice' });
    const route = new URL(String(input)).pathname;
    const key = new Headers(options?.headers).get('Idempotency-Key');
    if (route.endsWith('/capabilities')) return Response.json({ mutation_receipts: 1 });
    if (route.includes('/receipts/')) return Response.json(receipts.get(key ?? '') ?? {}, { status: receipts.has(key ?? '') ? 200 : 404 });
    if (route.endsWith('/access')) return Response.json({ id: 1, item_type: 'rsform', time_update: current.time_update,
      can_write: authorization === `Bearer ${KEY}`, can_publish_schema: authorization === `Bearer ${KEY}` });
    if (options?.method === 'POST' && /^\/api\/agents\/(rsforms|models|oss)$/.test(route)) {
      const body = JSON.parse(String(options.body));
      const item = { ...body, id: 100 + created.size,
        owner: 7, time_update: '2026-11-13T00:00:00Z', items: body.schema?.items ?? [], operations: [], blocks: [] };
      created.set(item.id, item);
      if (key) receipts.set(key, { target_id: item.id, revision: item.time_update, version_id: null });
      return Response.json(item, { status: 201 });
    }
    if (route.endsWith('/context-search')) return Response.json({ ids: [...created.keys()] });
    const createdId = Number(route.split('/').at(-2));
    const item = created.get(createdId);
    if (item) {
      const nextRevision = '2026-11-13T00:01:00Z';
      if (route.endsWith('/publish')) {
        const body = JSON.parse(String(options!.body));
        if (body.expected_time_update !== item.time_update) return Response.json({}, { status: 409 });
        const schema = { ...item, ...body.schema, id: createdId, time_update: nextRevision };
        created.set(createdId, schema);
        return Response.json({ version: 1, schema });
      }
      if (route.endsWith('/set-value')) {
        const headers = new Headers(options?.headers);
        if (headers.get('X-Expected-Time-Update') !== item.time_update) return Response.json({}, { status: 409 });
        const values = JSON.parse(String(options!.body)) as Array<{ target: number; type: string; data: unknown }>;
        const model = { ...item, time_update: nextRevision,
          items: values.map(({ target, type, data }) => ({ id: target, type, value: data })) };
        created.set(createdId, model);
        return Response.json(model);
      }
      return Response.json(item);
    }
    if (String(input).endsWith('/description')) {
      const body = JSON.parse(String(options!.body));
      if (body.expected_time_update !== current.time_update) return Response.json({}, { status: 409 });
      current = { ...current, description: body.description, time_update: '2026-11-06T02:00:00Z' };
      return Response.json({ id: 1, description: current.description, time_update: current.time_update });
    }
    if (String(input).endsWith('/publish')) {
      const body = JSON.parse(String(options!.body));
      if (key && body.expected_time_update !== current.time_update) return Response.json({}, { status: 409 });
      current = { ...current, ...body.schema, id: 1, time_update: '2026-11-06T02:00:00Z' };
      if (key) receipts.set(key, { target_id: 1, version_id: 1, revision: current.time_update,
        target_metadata: { owner: current.owner, location: current.location, access_policy: current.access_policy } });
      return Response.json({ version: 1, schema: current, committed_time_update: current.time_update });
    }
    return Response.json(current);
  });
  const vault = new PortalVault(path.join(directory, 'vault'), randomBytes(32));
  const publisher = new PortalPublisher(
    vault,
    new PortalClient('https://portal-api.example', remote),
    undefined,
    new PortalCreations(path.join(directory, 'creations'))
  );
  const service = createRSToolHttpServer({
    // These tests isolate account/Portal deadlines, including 80 ms budgets.
    // Real computation processes are covered by compute-pool and HTTP integration tests.
    isolateComputations: false,
    ...policy,
    persistenceDir: path.join(directory, 'workspaces'),
    verifyToken: createBearerIdentityVerifier([
      { subject: 'alice', token: ALICE },
      { subject: 'bob', token: BOB },
      { subject: 'alice', projectId: 'research-a', token: PROJECT_A },
      { subject: 'alice', projectId: 'research-b', token: PROJECT_B },
      { subject: 'bob', projectId: 'research-a', token: PROJECT_OTHER_USER },
    ]),
    portal: portalEnabled
      ? {
          publisher,
          publicOrigin: ORIGIN,
          projectsForSubject: subject => subject === 'alice' ? ['research-a', 'research-b'] : ['research-a'],
          verifyAccountToken: createBearerTokenVerifier([
            { subject: 'alice', token: ACCOUNT_ALICE },
            { subject: 'bob', token: ACCOUNT_BOB },
          ]),
        }
      : undefined,
  });
  await new Promise<void>((resolve) => service.server.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => service.close());
  const url = `http://127.0.0.1:${(service.server.address() as AddressInfo).port}`;
  const connect = async (token: string, workspace: string) => {
    const client = new Client({ name: 'portal-test', version: '1' });
    const transport = new StreamableHTTPClientTransport(new URL(url + '/mcp/' + workspace), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    await client.connect(transport);
    cleanup.push(() => client.close());
    return { client, transport };
  };
  const { client, transport } = await connect(ALICE, 'test');
  const account = (route: string, method = 'GET', body?: unknown, token = ACCOUNT_ALICE, origin = ORIGIN) =>
    fetch(url + '/portal/api/' + route, {
      method,
      headers: { Authorization: `Bearer ${token}`, Origin: origin, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { url, account, client, transport, connect, remote, directory, service, publisher, vault };
}

it('enrolls once and creates and verifies a schema and linked model from another chat in the project', { timeout: 15_000 }, async () => {
  const app = await start();
  const chatA = await app.connect(PROJECT_A, 'chat-a');
  const chatB = await app.connect(PROJECT_A, 'chat-b');
  const call = (name: string, args: Record<string, unknown> = {}) => chatB.client.callTool({ name, arguments: args });
  const status = await chatA.client.callTool({ name: 'portal_connection_status', arguments: {} });
  expect(status.structuredContent).toMatchObject({ connected: false, reason: 'not_connected',
    connectionPage: `${ORIGIN}/portal/account?project=research-a` });
  const connection = 'connection?project=research-a';
  expect(await (await app.account('projects')).json()).toEqual({ projects: ['research-a', 'research-b'] });
  expect((await app.account(connection, 'PUT', { key: KEY }, PROJECT_A)).status).toBe(401);
  expect((await app.account('connection?project=foreign', 'PUT', { key: KEY })).status).toBe(403);
  const enrollment = await app.account(connection, 'PUT', { key: KEY });
  expect(enrollment.status).toBe(200);
  expect(await enrollment.text()).not.toContain(KEY);
  const live = await call('portal_connection_status');
  expect(live.structuredContent).toMatchObject({ connected: true, mode: 'project', account: { id: 7 } });
  expect(JSON.stringify(live)).not.toContain(KEY);
  const stored = fs.readdirSync(path.join(app.directory, 'vault')).find(file => file.startsWith('project-'))!;
  expect(fs.readFileSync(path.join(app.directory, 'vault', stored), 'utf8')).not.toContain(KEY);

  const otherProject = await app.connect(PROJECT_B, 'chat-b');
  const otherUser = await app.connect(PROJECT_OTHER_USER, 'chat-b');
  expect((await fetch(`${app.url}/mcp/chat-b`, { method: 'POST', headers: {
    Authorization: `Bearer ${PROJECT_B}`, 'Mcp-Session-Id': chatB.transport.sessionId!,
  } })).status).toBe(404);
  for (const client of [otherProject.client, otherUser.client, app.client]) {
    const denied = await client.callTool({ name: 'portal_get_details', arguments: { targetId: 1, kind: 'schema' } });
    expect(denied.isError).toBe(true);
    expect(JSON.stringify(denied)).not.toContain(KEY);
  }
  expect((await app.account('connection', 'PUT', { key: READ_KEY })).status).toBe(200);
  expect((await otherProject.client.callTool({ name: 'portal_connection_status' })).structuredContent)
    .toMatchObject({ connected: false, reason: 'not_connected' });

  const metadata = { title: 'Demo', alias: 'DEMO', location: '/U/Project', accessPolicy: 'private' };
  expect((await call('portal_create_schema', { ...metadata, requestId: 'create-schema' })).structuredContent)
    .toMatchObject({ targetId: 100, verified: true });
  expect((await call('apply_schema_patch', { items: [
    { alias: 'X1', term: 'Objects' }, { alias: 'D1', definitionFormal: 'X1' },
  ] })).isError).not.toBe(true);
  expect((await call('portal_publish_schema', { targetId: 100 })).structuredContent).toMatchObject({ verified: true });
  const schema = await call('portal_get_details', { kind: 'schema', targetId: 100 });
  const items = (schema.structuredContent as { items: Array<{ id: number; alias: string; definition_formal: string }> }).items;
  expect(items).toEqual(expect.arrayContaining([expect.objectContaining({ alias: 'D1', definition_formal: 'X1' })]));
  const target = items.find(item => item.alias === 'X1')!.id;
  expect((await call('portal_create_model', { ...metadata, schemaId: 100, requestId: 'create-model' })).structuredContent)
    .toMatchObject({ targetId: 101, verified: true });
  const model = await call('portal_get_details', { kind: 'model', targetId: 101 });
  const args = { targetId: 101, expectedTimeUpdate: (model.structuredContent as { time_update: string }).time_update,
    values: [{ target, type: 'basic', data: { 1: 'Item' } }] };
  expect((await call('portal_set_model_values', args)).structuredContent).toMatchObject({ targetId: 101, schemaId: 100, verified: true });
  expect((await call('portal_set_model_values', args)).structuredContent).toMatchObject({
    error: { message: expect.stringContaining('Portal model changed') },
  });
  expect((await call('portal_get_details', { kind: 'model', targetId: 101 })).structuredContent)
    .toMatchObject({ schema: 100, items: [{ id: target, type: 'basic', value: { 1: 'Item' } }] });
  const written = { id: 101, schema: 100, time_update: '2026-11-13T00:02:00Z' };
  const countModelWrites = () => app.remote.mock.calls.filter(([url, options]) =>
    String(url).endsWith('/set-value') && options?.method === 'POST').length;
  for (const readback of [Response.json({}, { status: 503 }), Response.json({ ...written,
    items: [{ id: target, type: 'basic', value: { 1: 'Changed independently' } }] })]) {
    const postsBefore = countModelWrites();
    app.remote.mockResolvedValueOnce(Response.json(written)).mockResolvedValueOnce(readback);
    expect((await call('portal_set_model_values', { ...args, expectedTimeUpdate: '2026-11-13T00:01:00Z' })).structuredContent)
      .toMatchObject({ error: { message: expect.stringContaining('verification failed') } });
    expect(countModelWrites()).toBe(postsBefore + 1);
  }
  const proposal = await call('portal_prepare_publication', { targetId: 100 });
  expect(proposal.structuredContent).toMatchObject({ confirmationPage: '/portal/account?project=research-a' });
  expect(await (await app.account('publications')).json()).toEqual([]);
  expect(await (await app.account('publications?project=research-a', 'GET', undefined, ACCOUNT_BOB)).json()).toEqual([]);
  expect(await (await app.account('publications?project=research-a')).json()).toHaveLength(1);
  expect((await app.account(connection, 'DELETE')).status).toBe(200);
  expect(await (await app.account('publications?project=research-a')).json()).toEqual([]);
  expect(await (await app.account('connection')).json()).toMatchObject({ connected: true, mode: 'personal' });
  for (const client of [chatA.client, chatB.client]) {
    expect((await client.callTool({ name: 'portal_connection_status' })).structuredContent)
      .toMatchObject({ connected: false, reason: 'not_connected' });
  }
});

it('reports read-only, revoked and expired project credentials without returning secrets', { timeout: 15_000 }, async () => {
  const app = await start();
  const { client } = await app.connect(PROJECT_A, 'chat');
  const connection = 'connection?project=research-a';
  expect((await app.account(connection, 'PUT', { key: KEY })).status).toBe(200);
  const requestId = 'recover-schema';
  expect((await client.callTool({ name: 'portal_create_schema', arguments: {
    requestId, title: 'Recoverable', alias: 'REC', location: '/U/Project', accessPolicy: 'private',
  } })).structuredContent).toMatchObject({ verified: true });
  expect((await app.account(connection, 'PUT', { key: READ_KEY })).status).toBe(200);
  const status = () => client.callTool({ name: 'portal_connection_status' });
  expect((await status()).structuredContent).toMatchObject({ connected: true, keyPolicy: { scopes: ['read'] } });
  expect((await client.callTool({ name: 'portal_get_creation_status', arguments: { requestId } })).structuredContent)
    .toMatchObject({ state: 'created', targetId: 100 });
  expect((await client.callTool({ name: 'portal_get_details', arguments: { kind: 'schema', targetId: 1 } })).isError).not.toBe(true);
  expect((await client.callTool({ name: 'portal_update_description', arguments: {
    targetId: 1, expectedTimeUpdate: '2026-11-06T01:00:00Z', description: 'test',
  } })).structuredContent).toMatchObject({ error: { message: 'Portal key does not allow write' } });

  app.remote.mockResolvedValueOnce(Response.json({ detail: READ_KEY }, { status: 401 }));
  const revoked = await status();
  expect(revoked.structuredContent).toMatchObject({ connected: false, reason: 'key_invalid_or_revoked' });
  expect(JSON.stringify(revoked)).not.toContain(READ_KEY);
  app.remote.mockResolvedValueOnce(Response.json({ detail: READ_KEY }, { status: 401 }));
  const receipt = await client.callTool({ name: 'portal_get_creation_status', arguments: { requestId } });
  expect(receipt.structuredContent).toMatchObject({ error: { message: expect.stringContaining('invalid or revoked') } });
  expect(receipt.structuredContent).not.toHaveProperty('targetId');
  app.remote.mockResolvedValueOnce(Response.json({ detail: READ_KEY }, { status: 401 }));
  const denied = await client.callTool({ name: 'portal_get_details', arguments: { kind: 'schema', targetId: 1 } });
  expect(denied.structuredContent).toMatchObject({ error: { message: expect.stringContaining('invalid or revoked') } });
  expect(JSON.stringify(denied)).not.toContain(READ_KEY);

  app.vault.set(['alice', 'research-a'], READ_KEY, { id: 7, username: 'Alice' }, { scopes: ['write'], expiresAt: null });
  app.remote.mockResolvedValueOnce(Response.json({}, { status: 404 }));
  const writeOnly = await client.callTool({ name: 'portal_get_description', arguments: { targetId: 1 } });
  expect(writeOnly.structuredContent).toMatchObject({ error: { message: 'Portal key does not allow read' } });

  app.vault.set(['alice', 'research-a'], READ_KEY, { id: 7, username: 'Alice' }, {
    scopes: ['read'], expiresAt: '2001-01-01T00:00:00Z',
  });
  const requests = app.remote.mock.calls.length;
  expect((await status()).structuredContent).toMatchObject({ connected: false, reason: 'key_expired' });
  expect((await client.callTool({ name: 'portal_get_details', arguments: { kind: 'schema', targetId: 1 } })).structuredContent)
    .toMatchObject({ error: { message: expect.stringContaining('Portal key expired') } });
  expect(app.remote.mock.calls).toHaveLength(requests);

  app.remote.mockResolvedValueOnce(Response.json({ id: 1, description: 'Public', time_update: '2026-11-06T01:00:00Z' }));
  expect((await client.callTool({ name: 'portal_get_description', arguments: { targetId: 1 } })).structuredContent)
    .toMatchObject({ targetId: 1, description: 'Public' });
  expect(new Headers(app.remote.mock.lastCall?.[1]?.headers).has('Authorization')).toBe(false);
});

it('keeps credentials outside MCP and enforces the authenticated account for approval and disconnect', async () => {
  const app = await start();
  const page = await fetch(app.url + '/portal/account');
  expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  expect(page.headers.get('cache-control')).toBe('no-store');
  expect(await page.text()).not.toContain(KEY);
  const script = await fetch(app.url + '/portal/account.js');
  expect(await script.text()).not.toContain('localStorage');
  expect((await app.account('connection', 'PUT', { key: KEY }, ACCOUNT_ALICE, 'https://evil.example')).status).toBe(
    403
  );
  expect((await app.account('connection', 'PUT', { key: KEY, subject: 'bob' })).status).toBe(400);
  const connection = await app.account('connection', 'PUT', { key: KEY });
  expect(connection.status).toBe(200);
  expect(await connection.json()).toMatchObject({ account: { username: 'Alice' } });
  expect(await (await app.account('connection', 'GET', undefined, ACCOUNT_BOB)).json()).toMatchObject({
    connected: false,
  });
  const tools = await app.client.listTools();
  expect(tools.tools.map((tool) => tool.name)).toContain('portal_prepare_publication');
  expect(tools.tools.map((tool) => tool.name)).not.toContain('portal_publish');
  await app.client.callTool({
    name: 'apply_schema_patch',
    arguments: { items: [{ alias: 'X1', term: 'object', convention: 'Objects' }] },
  });
  const invalid = await app.client.callTool({
    name: 'portal_prepare_publication',
    arguments: { targetId: 1, key: KEY },
  });
  expect(invalid.isError).toBe(true);
  expect(JSON.stringify(invalid)).not.toContain(KEY);
  const prepared = await app.client.callTool({ name: 'portal_prepare_publication', arguments: { targetId: 1 } });
  expect(prepared.isError).not.toBe(true);
  const drafts = (await (await app.account('publications')).json()) as Array<{ id: string; digest: string }>;
  expect(drafts).toHaveLength(1);
  expect(JSON.stringify(drafts)).not.toContain(KEY);
  const { id, digest } = drafts[0];
  expect(await (await app.account('publications', 'GET', undefined, ACCOUNT_BOB)).json()).toEqual([]);
  expect((await app.account(`publications/${id}/confirm`, 'POST', { digest }, ACCOUNT_BOB)).status).toBe(400);
  expect((await app.account(`publications/${id}/confirm`, 'POST', { digest, targetId: 2 })).status).toBe(400);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(0);
  expect((await app.account(`publications/${id}/confirm`, 'POST', { digest })).status).toBe(200);
  expect((await app.account(`publications/${id}/confirm`, 'POST', { digest })).status).toBe(400);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(1);
  expect((await app.account('connection', 'DELETE')).status).toBe(200);
  const status = await app.client.callTool({ name: 'portal_connection_status', arguments: {} });
  expect(JSON.stringify(status)).toContain('false');
  await app.transport.terminateSession();
  expect(await (await app.account('publications')).json()).toEqual([]);
});

it('requires independent human authentication for account APIs', async () => {
  const app = await start();
  expect((await fetch(app.url + '/portal/api/connection')).status).toBe(401);
  expect((await app.account('connection', 'PUT', { key: KEY }, 'invalid')).status).toBe(401);
  expect((await app.account('connection', 'GET', undefined, ALICE)).status).toBe(401);
  expect((await app.account('connection', 'PUT', { key: KEY }, ALICE)).status).toBe(401);
  expect(
    (
      await fetch(app.url + '/mcp/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ACCOUNT_ALICE}`, 'Content-Type': 'application/json' },
        body: '{}',
      })
    ).status
  ).toBe(401);
  expect(
    (await app.account('publications/00000000-0000-0000-0000-000000000000/confirm', 'POST', { digest: 'x' }, ALICE))
      .status
  ).toBe(401);
  expect(app.remote).not.toHaveBeenCalled();
});

it('removes a pending proposal when its MCP session terminates without disconnecting the key', async () => {
  const app = await start();
  await app.client.callTool({ name: 'ensure_session', arguments: {} });
  expect((await app.account('connection', 'PUT', { key: KEY })).status).toBe(200);
  const prepared = await app.client.callTool({ name: 'portal_prepare_publication', arguments: { targetId: 1 } });
  expect(prepared.isError).not.toBe(true);
  expect(await (await app.account('publications')).json()).toHaveLength(1);
  await app.transport.terminateSession();
  expect(await (await app.account('publications')).json()).toEqual([]);
  expect(await (await app.account('connection')).json()).toMatchObject({ connected: true });
});

it('does not expose Portal routes or tools when the integration is absent', async () => {
  const app = await start(false);
  expect((await fetch(app.url + '/portal/account')).status).toBe(404);
  expect(
    (await fetch(app.url + '/portal/api/connection', { headers: { Authorization: `Bearer ${ALICE}` } })).status
  ).toBe(404);
  const names = (await app.client.listTools()).tools.map((tool) => tool.name);
  expect(names.some((name) => name.startsWith('portal_'))).toBe(false);
  expect(app.remote).not.toHaveBeenCalled();
});

it('rejects queued approval when an in-flight preparation outlives source retention', async () => {
  const now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  try {
    const app = await start(true, { sessionRetentionMs: 1000, sessionCleanupIntervalMs: 10 });
    expect((await app.account('connection', 'PUT', { key: KEY })).status).toBe(200);
    await app.client.callTool({ name: 'apply_schema_patch', arguments: { items: [{ alias: 'X1', term: 'object', convention: 'Objects' }] } });
    const first = await app.client.callTool({ name: 'portal_prepare_publication', arguments: { targetId: 1 } });
    expect(first.isError).not.toBe(true);
    const drafts = await (await app.account('publications')).json() as Array<{ id: string; digest: string }>;
    const { id, digest } = drafts[0];
    app.remote.mockImplementationOnce(async () => {
      entered();
      await gate;
      return Response.json({ id: 1, alias: 'OLD', items: [], time_update: '2026-11-06T01:00:00Z' });
    });
    const preparing = app.client.callTool({ name: 'portal_prepare_publication', arguments: { targetId: 1 } });
    await started;
    clock.mockReturnValue(now + 1001);
    const approval = app.account(`publications/${id}/confirm`, 'POST', { digest });
    release();
    expect((await preparing).isError).toBe(true);
    expect((await approval).status).toBe(400);
    expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(0);
  } finally { release(); clock.mockRestore(); }
}, 15_000);

it('deleting the selected stored session invalidates its pending publications but preserves the personal connection', async () => {
  const app = await start();
  expect((await app.account('connection', 'PUT', { key: KEY })).status).toBe(200);
  await app.client.callTool({ name: 'apply_schema_patch', arguments: {
    items: [{ alias: 'X1', term: 'object', convention: 'Objects' }]
  } });
  expect((await app.client.callTool({ name: 'portal_prepare_publication', arguments: { targetId: 1 } })).isError).not.toBe(true);
  expect(await (await app.account('publications')).json()).toHaveLength(1);
  const listed = await app.client.callTool({ name: 'list_stored_sessions', arguments: {} });
  const content = listed.content as Array<{ type: string; text: string }>;
  const row = JSON.parse(content[0].text).items[0];
  const deleted = await app.client.callTool({ name: 'delete_stored_session', arguments: {
    sessionRef: row.sessionRef, expectedRevision: row.revision, confirm: true, allowCurrent: true
  } });
  expect(deleted.isError).not.toBe(true);
  expect(await (await app.account('publications')).json()).toEqual([]);
  expect(await (await app.account('connection')).json()).toMatchObject({ connected: true, mode: 'personal' });
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(0);
}, 20_000);


it('updates description through MCP without a local model and rejects identity overrides', async () => {
  const app = await start();
  await app.account('connection', 'PUT', { key: KEY });
  const catalog = await app.client.listTools();
  expect(catalog.tools.map(tool => tool.name)).toContain('portal_update_description');
  expect(catalog.tools.find(tool => tool.name === 'portal_get_description')?.annotations?.readOnlyHint).toBe(true);
  const current = await app.client.callTool({ name: 'portal_get_description', arguments: { targetId: 1 } });
  expect(current.isError).not.toBe(true);
  expect(current.structuredContent).toEqual({ targetId: 1, description: '', time_update: '2026-11-06T01:00:00Z' });
  expect(JSON.stringify(current)).not.toContain(KEY);
  expect((await app.client.callTool({ name: 'portal_get_description', arguments: { targetId: 1, subject: 'bob' } })).isError).toBe(true);
  const args = { targetId: 1, expectedTimeUpdate: (current.structuredContent as Record<string, unknown>).time_update, description: 'Comment' };
  for (const extra of [{ key: KEY }, { subject: 'bob' }, { schema: {} }]) {
    const rejected = await app.client.callTool({ name: 'portal_update_description', arguments: { ...args, ...extra } });
    expect(rejected.isError).toBe(true);
    expect(JSON.stringify(rejected)).not.toContain(KEY);
  }
  const updated = await app.client.callTool({ name: 'portal_update_description', arguments: args });
  expect(updated.isError).not.toBe(true);
  expect(updated.structuredContent).toMatchObject({ targetId: 1, description: 'Comment', time_update: '2026-11-06T02:00:00Z' });
  expect((await app.client.callTool({ name: 'get_current_session', arguments: {} })).structuredContent).toBeUndefined();
  expect(await (await app.account('publications')).json()).toEqual([]);
  expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(0);
});


it('pins a description-only Portal operation during HTTP timeout and does not release its lease early', async () => {
  const app = await start(true, { requestTimeoutMs: 100 });
  await app.account('connection', 'PUT', { key: KEY });
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const normal = app.remote.getMockImplementation()!;
  app.remote.mockImplementationOnce(async (...args) => { entered(); await gate; return normal(...args); });
  const active = app.client.callTool({ name: 'portal_update_description', arguments: {
    targetId: 1, expectedTimeUpdate: '2026-11-06T01:00:00Z', description: 'Comment' } }).catch(() => undefined);
  await started;
  const url = app.url + '/mcp/test/connection';
  const headers = { Authorization: `Bearer ${ALICE}` };
  try {
    await vi.waitFor(async () => {
      expect(await (await fetch(url, { headers })).json()).toMatchObject({ state: 'draining', busy: true });
    });
    const snapshot = await fetch(url, { headers });
    expect((await fetch(url, { method: 'DELETE', headers: { ...headers, 'If-Match': snapshot.headers.get('etag')! } })).status).toBe(409);
  } finally { release(); }
  await active;
  await vi.waitFor(async () => {
    expect(await (await fetch(url, { headers })).json()).toMatchObject({ state: 'disconnected' });
  });
});


it.each(['binding', 'publication'] as const)('bounds an account %s response but waits for its actual Portal operation during shutdown', async mode => {
  const app = await start(true, { requestTimeoutMs: 80 });
  let route = 'connection', method = 'PUT';
  let body: Record<string, unknown> = { key: KEY };
  if (mode === 'publication') {
    await app.account('connection', 'PUT', { key: KEY });
    await app.client.callTool({ name: 'apply_schema_patch', arguments: { initial: { comment: 'Published description' } } });
    const prepared = await app.client.callTool({ name: 'portal_prepare_publication', arguments: { targetId: 1 } });
    expect(prepared.isError).not.toBe(true);
    const [proposal] = await (await app.account('publications')).json() as Array<{ id: string; digest: string }>;
    route = `publications/${proposal.id}/confirm`;
    method = 'POST';
    body = { digest: proposal.digest };
  }
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const normal = app.remote.getMockImplementation()!;
  app.remote.mockImplementationOnce(async (...args) => { entered(); await gate; return normal(...args); });
  const pending = app.account(route, method, body).then(() => 'delivered', () => 'closed');
  await started;
  let closing: Promise<void> | undefined;
  let closed = false;
  try {
    expect(await Promise.race([pending, new Promise(resolve => setTimeout(() => resolve('still-open'), 250))])).toBe('closed');
    expect((await app.client.callTool({ name: 'ping', arguments: {} })).isError).not.toBe(true);
    closing = app.service.close().then(() => { closed = true; });
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(closed).toBe(false);
  } finally { release(); }
  await closing;
  await pending;
  expect(app.publisher.connection('alice')).toMatchObject({ connected: true });
  if (mode === 'publication') {
    expect(app.remote.mock.calls.filter(([url]) => String(url).endsWith('/publish'))).toHaveLength(1);
    expect(await app.publisher.getDescription('alice', 1)).toMatchObject({ description: 'Published description',
      time_update: '2026-11-06T02:00:00Z' });
  }
});

it('bounds a partial account body and does not start a Portal operation after it aborts', async () => {
  const app = await start(true, { requestTimeoutMs: 80 });
  await new Promise<void>(resolveClose => {
    const req = request(app.url + '/portal/api/connection', { method: 'PUT', headers: {
      Authorization: `Bearer ${ACCOUNT_ALICE}`, Origin: ORIGIN, 'Content-Type': 'application/json', 'Content-Length': '1000' } });
    req.on('error', () => resolveClose());
    req.on('close', () => resolveClose());
    req.write('{"key":');
  });
  await app.service.close();
  expect(app.remote).not.toHaveBeenCalled();
  expect(app.publisher.connection('alice')).toMatchObject({ connected: false });
});

it('moves a library item with a personal write credential, no session and no unguarded retries', async () => {
  const app = await start();
  const name = 'portal_set_location';
  const tool = (await app.client.listTools()).tools.find(entry => entry.name === name);
  expect(tool?.annotations?.destructiveHint).toBe(true);
  const args = { targetId: 7, expectedTimeUpdate: '2026-11-06T01:00:00.123456Z', expectedLocation: '/S', location: '/U/Новая' };
  expect(tool?.inputSchema.required).toEqual(Object.keys(args));
  const move = (fields: Record<string, unknown> = {}) => app.client.callTool({ name, arguments: { ...args, ...fields } });
  await app.account('connection', 'PUT', { key: READ_KEY });
  expect((await move()).isError).toBe(true);
  expect(app.remote.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  await app.account('connection', 'PUT', { key: KEY });
  const before = app.remote.mock.calls.length;
  for (const invalid of [{ subject: 'bob' }, { key: 'override' }, { owner: 8 }, { expectedLocation: undefined },
    { location: 'bad' }, { targetId: -1 }, { expectedTimeUpdate: undefined }])
    expect((await move(invalid)).isError).toBe(true);
  expect(app.remote.mock.calls).toHaveLength(before);
  const receipt = { id: 7, time_update: args.expectedTimeUpdate, location: args.location };
  app.remote.mockResolvedValueOnce(Response.json({ ...receipt, description: 'private' }));
  expect((await move()).structuredContent).toEqual(receipt);
  const [url, init] = app.remote.mock.lastCall!;
  expect(String(url)).toMatch(/\/api\/agents\/library\/7\/set-location$/);
  expect(init?.method).toBe('PATCH');
  expect(JSON.parse(String(init?.body))).toEqual({ expected_time_update: args.expectedTimeUpdate,
    expected_location: args.expectedLocation, location: args.location });
  for (const status of [403, 409]) {
    app.remote.mockResolvedValueOnce(Response.json({ detail: KEY }, { status }));
    const failure = await move();
    expect(failure.isError).toBe(true);
    expect(JSON.stringify(failure)).not.toContain(KEY);
  }
  expect(app.remote.mock.calls).toHaveLength(before + 3);
  expect((await app.client.callTool({ name: 'get_current_session', arguments: {} })).structuredContent).toBeUndefined();
});

it('edits a library card in one request without a model, credential overrides or automatic retries', async () => {
  const app = await start();
  await app.account('connection', 'PUT', { key: KEY });
  const tools = (await app.client.listTools()).tools.filter(tool => tool.name === 'portal_update_item');
  expect(tools).toHaveLength(1);
  expect(tools[0].annotations?.destructiveHint).toBe(true);
  const invoke = (fields: Record<string, unknown>) => app.client.callTool({
    name: 'portal_update_item', arguments: { targetId: 7, expectedTimeUpdate: '2026-11-06T01:00:00Z', ...fields },
  });
  const before = app.remote.mock.calls.length;
  for (const fields of [{}, { subject: 'bob', visible: false }, { key: 'override' }, { owner: true }, { items: [] }])
    expect((await invoke(fields)).isError).toBe(true);
  expect(app.remote.mock.calls).toHaveLength(before);
  const receipt = { id: 7, time_update: '2026-11-06T02:00:00Z', cascaded: 3 };
  app.remote.mockResolvedValueOnce(Response.json(receipt));
  const changes = { owner: 8, alias: 'Rights', visible: false, read_only: true };
  expect((await invoke(changes)).structuredContent).toEqual(receipt);
  expect(app.remote.mock.calls).toHaveLength(before + 1);
  const [url, init] = app.remote.mock.lastCall!;
  expect(String(url)).toMatch(/\/api\/agents\/library\/7$/);
  expect(init?.method).toBe('PATCH');
  expect(JSON.parse(String(init?.body))).toEqual({ expected_time_update: '2026-11-06T01:00:00Z', ...changes });
  expect((await app.client.callTool({ name: 'get_current_session', arguments: {} })).structuredContent).toBeUndefined();
});
