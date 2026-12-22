import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from "vitest";
import { CstType, RSToolAgent } from '@rsconcept/rstool';
import { createRSToolRpcServer, RSTOOL_RPC_CONTRACT } from '@rsconcept/rstool/http';
import { RSToolWrapperClient } from '@rsconcept/rstool/wrapper';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';

import { buildRSToolMcpServer } from "./server";
import { TOOL_DEFINITIONS } from "./tools";

describe("buildRSToolMcpServer", () => {
  it('matches import, analysis, diagnostics, modeling and stable errors across the four interfaces', async () => {
    const source = new RSToolAgent();
    source.applySchemaPatch({ items: [{ alias: 'X1' }, { alias: 'D1', definitionFormal: 'X1' }] });
    const payload = source.exportPortal({ kind: 'schema', format: 'object' });
    const library = new RSToolAgent();
    const imported = library.importData(payload, 'portal-schema');
    const subject = { subject: 'tester', projectId: 'contract' };
    const rpc = createRSToolRpcServer({ verifyToken: token => token === 'fixture' ? subject :
      token === 'other-project' ? { ...subject, projectId: 'other' } : null, resolveProjectAgent: () => library });
    await new Promise<void>(resolve => rpc.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${(rpc.address() as AddressInfo).port}`;
    const call = (body: object, token = 'fixture') => fetch(`${origin}/v1/rpc`, { method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const wrapperPath = fileURLToPath(new URL('./dist/wrapper/stdio-wrapper.js', import.meta.resolve('@rsconcept/rstool/package.json')));
    const stdio = new RSToolWrapperClient({ command: process.execPath, args: [wrapperPath] });
    const mcp = buildRSToolMcpServer();
    const sdk = new Client({ name: 'contract-test', version: '1' });
    const [client, server] = InMemoryTransport.createLinkedPair();
    try {
      const published = await (await fetch(`${origin}/v1/contract`)).json() as typeof RSTOOL_RPC_CONTRACT;
      expect(published).toEqual(RSTOOL_RPC_CONTRACT);
      expect(published.operations.every(({ mcpTool }: { mcpTool: string }) => TOOL_DEFINITIONS.some(tool => tool.name === mcpTool))).toBe(true);
      expect(await call({ id: 1, method: 'ping' }, 'wrong')).toMatchObject({ status: 401 });
      await mcp.connect(server);
      await sdk.connect(client);
      const rpcCall = async (method: string, params: object = {}, state?: object, returnSession = false) =>
        await (await call({ id: 1, method, params, state, returnSession })).json() as {
          ok: boolean; result?: unknown; session?: string; error?: { code: string };
        };
      const mcpCall = async (name: string, args: Record<string, unknown> = {}) => {
        const response = await sdk.callTool({ name, arguments: args });
        expect(response.isError).not.toBe(true);
        return response.structuredContent ?? JSON.parse((response.content as Array<{ text: string }>)[0].text);
      };
      const error = { code: 'NO_CURRENT_SESSION' };
      expect(() => new RSToolAgent().listDiagnostics()).toThrow(expect.objectContaining(error));
      await expect(stdio.call('listDiagnostics')).rejects.toThrow('NO_CURRENT_SESSION');
      expect(await rpcCall('listDiagnostics')).toMatchObject({ ok: false, error });
      expect((await sdk.callTool({ name: 'list_diagnostics' })).structuredContent).toMatchObject({ error });

      const importParams = { payload, kind: 'portal-schema' };
      const expectedHandle = { sessionId: expect.any(String), contractVersion: imported.contractVersion };
      expect(await stdio.call('importData', importParams)).toMatchObject(expectedHandle);
      expect(await mcpCall('import_data', importParams)).toMatchObject(expectedHandle);
      const httpImport = await rpcCall('importData', importParams, undefined, true);
      expect(httpImport).toMatchObject({ ok: true, result: expectedHandle, session: expect.any(String) });
      const inline = { session: httpImport.session! };
      const project = { sessionId: imported.sessionId };
      expect(await rpcCall('listDiagnostics', {}, project)).toMatchObject({ ok: true, result: library.listDiagnostics() });
      expect(await call({ id: 1, method: 'listDiagnostics', state: project }, 'other-project')).toMatchObject({ status: 403 });

      const expression = { expression: 'X1', cstType: CstType.TERM };
      const analysis = library.analyzeExpression(expression);
      expect(await stdio.call('analyzeExpression', expression)).toEqual(analysis);
      expect(await rpcCall('analyzeExpression', expression, inline)).toEqual({ id: 1, ok: true, result: analysis });
      expect(await mcpCall('analyze_expression', expression)).toEqual(analysis);
      const model = { set: [{ target: 1, value: { 0: 'zero', 1: 'one' } }] };
      const interpreted = await library.setModelValues(model);
      expect(await stdio.call('setModelValues', model)).toEqual(interpreted);
      expect(await mcpCall('set_model_values', model)).toEqual(interpreted);
      const httpModel = await rpcCall('setModelValues', model, inline, true);
      expect(httpModel).toMatchObject({ ok: true, result: interpreted, session: expect.any(String) });
      const evaluation = library.evaluate({ constituentId: 2 });
      expect(evaluation).toMatchObject({ success: true, value: [0, 1] });
      expect(await stdio.call('evaluate', { constituentId: 2 })).toEqual(evaluation);
      expect(await rpcCall('evaluate', { constituentId: 2 }, { session: httpModel.session! }))
        .toEqual({ id: 1, ok: true, result: evaluation });
      expect(await mcpCall('evaluate', { constituentId: 2 })).toEqual(evaluation);
    } finally {
      await sdk.close();
      await mcp.close();
      await stdio.close();
      await new Promise<void>((resolve, reject) => rpc.close(error => error ? reject(error) : resolve()));
    }
  }, 15_000);
  it.each(['ENAMETOOLONG', 'EFBIG', 'EINVAL', 'EUNLISTED_FS'])('sanitizes hosted filesystem code %s, including aggregated failures', async code => {
    const tool = new RSToolAgent();
    const failure = Object.assign(new Error('Synthetic private path /private-state/model.json'),
      { code, syscall: 'open', path: '/private-state/model.json' });
    const create = vi.spyOn(tool, 'createSession').mockImplementation(() => {
      throw new AggregateError([failure], 'Rollback at /private-state/model.json');
    });
    const server = buildRSToolMcpServer({ tool, sanitizeStorageErrors: true });
    const client = new Client({ name: 'storage-error-test', version: '1' });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(remote);
      await client.connect(local);
      const result = await client.callTool({ name: 'create_session', arguments: {} });
      expect(result.structuredContent).toMatchObject({ error: { code: 'SESSION_STORAGE_UNAVAILABLE' } });
      expect(JSON.stringify(result)).not.toContain('/private-state');
    } finally { create.mockRestore(); await client.close(); await server.close(); }
  });

  it('skips a cancelled mutation queued behind another request and continues serving calls', async () => {
    const tool = new RSToolAgent();
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const model = vi.spyOn(tool, 'setModelValues').mockImplementationOnce(async () => {
      entered();
      await gate;
      return { items: [] };
    });
    const create = vi.spyOn(tool, 'createSession');
    const server = buildRSToolMcpServer({ tool });
    const client = new Client({ name: 'cancel-queue-test', version: '1' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    let delivered!: () => void;
    const cancellationDelivered = new Promise<void>(resolve => { delivered = resolve; });
    const send = clientTransport.send.bind(clientTransport);
    const transportSend = vi.spyOn(clientTransport, 'send').mockImplementation(async (message, options) => {
      await send(message, options);
      if ('method' in message && message.method === 'notifications/cancelled') delivered();
    });
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const first = client.callTool({ name: 'set_model_values', arguments: {} });
      await started;
      const controller = new AbortController();
      const cancelled = client.callTool({ name: 'create_session', arguments: {} }, undefined, { signal: controller.signal });
      const rejection = expect(cancelled).rejects.toThrow();
      controller.abort();
      await rejection;
      await cancellationDelivered;
      release();
      await first;
      await client.callTool({ name: 'get_current_session', arguments: {} });
      expect(create).not.toHaveBeenCalled();
      expect(tool.getCurrentSession()).toBeNull();
    } finally {
      release();
      await client.close();
      await server.close();
      model.mockRestore();
      create.mockRestore();
      transportSend.mockRestore();
    }
  });

  it('serializes model writes and schema edits by default for stdio and other transports', async () => {
    const server = buildRSToolMcpServer();
    const client = new Client({ name: 'default-queue-test', version: '1' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      await client.callTool({ name: 'apply_schema_patch', arguments: { items: [{ alias: 'X1' }] } });
      const [model, patch] = await Promise.all([
        client.callTool({ name: 'set_model_values', arguments: { set: [{ target: 1, value: { 0: 'one' } }] } }),
        client.callTool({ name: 'apply_schema_patch', arguments: { items: [{ alias: 'X2' }] } }),
      ]);
      expect(model.isError).not.toBe(true);
      expect(patch.isError).not.toBe(true);
      const state = CallToolResultSchema.parse(await client.callTool({ name: 'get_session_state', arguments: {} }));
      const content = state.content[0];
      if (content.type !== 'text') throw new Error('Expected text result');
      expect(JSON.parse(content.text)).toMatchObject({ itemCount: 2, modelItemCount: 1 });
    } finally {
      await client.close();
      await server.close();
    }
  });
  it("exposes the rstool contract and guide as MCP tools", () => {
    const server = buildRSToolMcpServer();
    expect(server).toBeDefined();
    expect(TOOL_DEFINITIONS.map((t) => t.name)).toEqual([
      "ping",
      "list_methods",
      "get_rstool_guide",
      "ensure_session",
      "create_session",
      "set_current_session",
      "get_current_session",
      "apply_schema_patch",
      "get_session_state",
      "analyze_expression",
      "preview_structure",
      "list_diagnostics",
      "commit_step",
      "export_session",
      "export_portal",
      "import_data",
      "set_model_values",
      "get_model_state",
      "evaluate",
      "recalculate_model",
      "restore_order",
      "synthesize",
    ]);
  });

  it('advertises the full patch and keeps Portal fields across a partial edit', async () => {
    const server = buildRSToolMcpServer();
    const client = new Client({ name: 'patch-test', version: '1' });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(remote);
      await client.connect(local);
      const catalog = await client.listTools();
      expect(catalog.tools.find(item => item.name === 'apply_schema_patch')?.inputSchema.properties?.items)
        .toMatchObject({ items: { properties: {
          crucial: { type: 'boolean' }, typificationManual: { type: 'string' }, valueIsProperty: { type: 'boolean' },
          termForms: { items: { required: ['text', 'tags'] } }
        } } });
      const termForms = [{ text: 'sets', tags: 'plur' }];
      for (const patch of [
        { alias: 'X1', term: 'set', convention: 'nodes', crucial: true, typificationManual: 'B(X1)', valueIsProperty: true, termForms },
        { alias: 'X1', term: 'collection' }
      ]) {
        const result = await client.callTool({ name: 'apply_schema_patch', arguments: { items: [patch] } });
        expect(result.structuredContent).toMatchObject({ success: true });
      }
      const result = await client.callTool({ name: 'export_portal', arguments: { kind: 'schema', format: 'object' } });
      expect(result.structuredContent).toMatchObject({ items: [{
        alias: 'X1', term_raw: 'collection', crucial: true, typification_manual: 'B(X1)', value_is_property: true, term_forms: termForms
      }] });
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('serves read-only structure previews with structured results and diagnostics', async () => {
    const tool = new RSToolAgent();
    const server = buildRSToolMcpServer({ tool });
    const client = new Client({ name: 'structure-preview-test', version: '1' });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(remote);
      await client.connect(local);
      const catalog = await client.listTools();
      expect(catalog.tools.find(item => item.name === 'preview_structure')).toMatchObject({
        annotations: { readOnlyHint: true }, inputSchema: { required: ['constituentId'] }
      });
      await client.callTool({
        name: 'apply_schema_patch',
        arguments: { items: [{ id: 1, alias: 'S1', definitionFormal: 'ℬ(Z×Z)' }] }
      });
      const before = tool.exportSession();
      const result = await client.callTool({ name: 'preview_structure', arguments: { constituentId: 1 } });
      expect(result.structuredContent).toMatchObject({
        success: true, nodes: [{ key: 'root' }, { definition: 'Pr1(S1)' }, { definition: 'Pr2(S1)' }]
      });
      const missing = await client.callTool({ name: 'preview_structure', arguments: { constituentId: 99 } });
      expect(missing.structuredContent).toMatchObject({
        success: false, diagnostics: [{ code: 'CONSTITUENT_NOT_FOUND', constituentId: 99 }]
      });
      expect(tool.exportSession()).toBe(before);
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("list_diagnostics forwards flat kind and severity filters", () => {
    const definition = TOOL_DEFINITIONS.find((t) => t.name === "list_diagnostics")!;
    const calls: unknown[][] = [];
    const tool = {
      listDiagnostics: (...args: unknown[]) => {
        calls.push(args);
        return [];
      },
    };
    definition.invoke(tool as never, { kind: "schema", severity: "warning", sessionId: "s1" });
    expect(calls[0]).toEqual([{ kind: "schema", severity: "warning" }, "s1"]);
    definition.invoke(tool as never, {});
    expect(calls[1]).toEqual([undefined, undefined]);
  });

  it("each tool has a permissive but well-formed input schema", () => {
    for (const definition of TOOL_DEFINITIONS) {
      expect(definition.inputSchema.type).toBe("object");
      expect(typeof definition.description).toBe("string");
      expect(definition.description.length).toBeGreaterThan(0);
    }
  });
});


it('exposes actionable empty-session errors and structured model results', async () => {
  const tool = new RSToolAgent();
  const server = buildRSToolMcpServer({ tool });
  const client = new Client({ name: 'agent-contract-test', version: '1' });
  const [local, remote] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(remote); await client.connect(local);
    const empty = await client.callTool({ name: 'get_session_state', arguments: {} });
    expect(empty.structuredContent).toMatchObject({ error: { code: 'NO_CURRENT_SESSION' } });
    expect(tool.getCurrentSession()).toBeNull();
    const missing = await client.callTool({ name: 'set_current_session', arguments: { sessionId: 'missing' } });
    expect(missing.structuredContent).toMatchObject({ error: { code: 'SESSION_NOT_FOUND' } });
    await client.callTool({ name: 'apply_schema_patch', arguments: { items: [{ alias: 'X1', convention: 'Test elements' }] } });
    const invalid = await client.callTool({ name: 'set_model_values', arguments: { set: [{ target: 1, value: ['one'] }] } });
    expect(invalid.structuredContent).toMatchObject({ error: { code: 'TOOL_EXECUTION_FAILED', message: expect.stringContaining('object mapping integer element ids') } });
    const valid = await client.callTool({ name: 'set_model_values', arguments: { set: [{ target: 1, value: { 0: 'one' } }] } });
    expect(valid.isError).not.toBe(true);
    const result = CallToolResultSchema.parse(await client.callTool({ name: 'evaluate', arguments: { expression: '1+2', cstType: 'term' } }));
    expect(result.structuredContent).toMatchObject({ success: true, value: 3, statusName: 'HAS_DATA' });
    const text = result.content[0] as { type: string; text: string };
    expect(JSON.parse(text.text)).toEqual(result.structuredContent);
  } finally { await client.close(); await server.close(); }
});
