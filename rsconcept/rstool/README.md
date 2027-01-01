# @rsconcept/rstool

Agent-facing library for **incremental RSForm construction**, **RSLang expression analysis**, **diagnostics**, **modeling**, and **evaluation**. It wraps [`@rsconcept/domain`](https://www.npmjs.com/package/@rsconcept/domain) with a deterministic session contract, available through the library, stdio and HTTP RPC. MCP clients use the separate [`@rsconcept/rstool-mcp`](https://www.npmjs.com/package/@rsconcept/rstool-mcp) adapter.

**Contract version:** `4.1.0` — see [skills/rstool-runtime/REFERENCE.md](./skills/rstool-runtime/REFERENCE.md) for the full v4 API.

## Agent skill

Start with the [router](skills/rstool/SKILL.md). It selects the stage instructions for each task. The [method](docs/METHOD.md) explains how to design and review schemas. Use [check-brief](docs/BRIEF.md#проверка) to check requirements and scenarios.

## Install

```bash
npm install @rsconcept/rstool
```

`@rsconcept/domain` is a package dependency and is installed automatically.

## Installing the agent skill

After `npm install @rsconcept/rstool`, **you do not copy files yourself**. Ask your agent, for example:

> Install the rstool agent skill according to the package instructions.

The agent should read and follow:

`node_modules/@rsconcept/rstool/skills/INSTALL.md`

The agent adds a routing line to the project instructions and, if supported, a [stub](skills/README.md). The skills and reference files stay in the installed package.

## Quick use (library)

```ts
import { RSToolAgent } from '@rsconcept/rstool';

const tool = new RSToolAgent();
const result = tool.applySchemaPatch({
  items: [
    { alias: 'X1', term: 'nodes', convention: 'vertices of the graph' },
    { alias: 'D1', term: 'node count', definitionFormal: 'card(X1)' }
  ]
});
```

For a structure (`S#`), `evaluate({ constituentId })` reads its value in the model. To evaluate the domain itself, pass its formula as `expression` with `cstType: "term"`.

## Quick use (stdio wrapper)

```bash
npx rstool-wrapper      # one JSON request per line on stdin, one JSON response per line on stdout
```

Or run it as a child process from your own code:

```ts
import { RSToolWrapperClient } from '@rsconcept/rstool/wrapper';

const client = new RSToolWrapperClient({ command: 'npx', args: ['rstool-wrapper'] });
await client.waitUntilReady();
const session = await client.call<{ sessionId: string }>('createSession');
await client.close();
```

## HTTP and Portal REST

Use `PortalClient.updateItem` from `@rsconcept/rstool/portal` for [library card edits](docs/PORTAL-PUBLISH.md#карточка-элемента-библиотеки) with an exact revision.
Use `PortalClient.setLocation(id, time_update, currentLocation, newLocation)` for [moves](docs/PORTAL-PUBLISH.md#расположение-и-политика-доступа).

### Start the rstool RPC service

The package includes the `rstool-http` command. From a project with the package installed, set `RSTOOL_RPC_TOKEN_FILE` to a private file containing a random bearer token of 32–4096 non-whitespace characters and `RSTOOL_RPC_PROJECT` to a project ID. The ID starts with an ASCII letter or digit and can contain up to 64 letters, digits, dots, underscores or hyphens. Then run `npx --no-install rstool-http`. It listens on `127.0.0.1:8788`, with the port configurable via `RSTOOL_RPC_PORT`.

`GET /v1/contract` lists the operations and JSON envelope schemas. Send a session export with each CLI request that needs prior state. A shared deployment can use `createRSToolRpcServer` from `@rsconcept/rstool/http` with its own credential verifier and a private agent per authenticated subject and project. Computations run in-process. Use this service with trusted callers, and terminate TLS at the gateway for remote access. [HTTP RPC contract](skills/rstool-runtime/REFERENCE.md#http-api-rstool)

The server gives `verifyToken` an abort signal and five seconds by default. A timeout returns `503 AUTH_TIMEOUT`, and the host can set `verifyTimeoutMs`. The response size limit applies to successful and failed `POST /v1/rpc` calls. A `413 RESPONSE_TOO_LARGE` response uses `id: null` if the original ID would put the error over the limit.

This Python example sends `session.json` from the current directory to the default local port.

```python
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

token = Path(os.environ['RSTOOL_RPC_TOKEN_FILE']).read_text(encoding='utf-8').strip()
data = json.dumps({'id': 1, 'method': 'listDiagnostics',
                   'state': {'session': Path('session.json').read_text(encoding='utf-8')}}).encode()
request = Request('http://127.0.0.1:8788/v1/rpc', data=data,
                  headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
with urlopen(request, timeout=20) as response:
    print(json.load(response))
```

### Read Portal through REST

```ts
import { PortalClient } from '@rsconcept/rstool/portal';

const portal = new PortalClient('https://api.portal.acconcept.ru');
const metadata = await portal.getAccess(856, { anonymous: true });
```

Supply a trusted `credential` callback for protected operations. For schema details use `tool.importData(payload, 'portal-details')`. For a [model](docs/PORTAL-MODELS.md), import its schema first and apply the bindings with `setModelValues`. Use the [Portal REST API](docs/PORTAL-API.md) for OSS operations. The OpenAPI document is at `/schema`.

## Session integrity

`setModelValues` works on a detached draft. Reads see the last committed state while it runs. If another operation changes that session before the draft commits, the promise rejects with `Session changed during model update; read the current state and retry`. The newer edit is preserved. Await each write when using the library directly; independent sessions can update concurrently.

Schema patches, synthesis, ordering, recalculation and diagnostic/revision updates stage their synchronous changes in memory. A persistence failure restores the previous live state. Returned model, schema and diagnostic data do not grant mutable access to the committed session.

The stdio handler and MCP server serialize requests per agent by default, including JSON-RPC tool batches. Custom MCP hosts can explicitly disable `serializeToolCalls`; direct concurrent library calls still use the draft conflict check.

Persistence writes and flushes a private temporary sibling before renaming it over the target. Failed writes, flushes and renames leave the previous target intact. Session files and `_current.json` are individually atomic, not a multi-file transaction. If the pointer update fails after a new session was saved, the complete session file can remain while the active pointer stays unchanged. Filesystem/hardware durability across power loss and multiple writers are outside this guarantee. Use one live agent per persistence directory and retain backups. Persisted session IDs cannot be `_current` or Windows device names and cannot contain path separators, `..`, control characters or Windows filename metacharacters.

On resume, an unsafe ID in an existing `_current.json` is treated as an absent pointer, allowing `ensureSession` to create a fresh session. The legacy session file is left untouched.

## Publishing

The npm release checklist lives in the repository. [PUBLISHING.md](https://github.com/IRBorisov/ConceptPortal/blob/main/rsconcept/rstool/PUBLISHING.md)

## Stdio protocol

- Input: one JSON request per line.
- Output: one JSON response per line.
- The wrapper keeps state in memory while the process is alive (or on disk when `RSTOOL_PERSISTENCE_DIR` is set).
- Session-dependent reads, analysis, exports and evaluation require an existing current session or explicit sessionId. Call ensureSession/createSession only when a session is needed; otherwise NO_CURRENT_SESSION is returned. getCurrentSession itself returns null when none exists.
- On startup, a ready handshake is printed.

[Method names](skills/rstool-runtime/REFERENCE.md#library--stdio--mcp) use `camelCase`. Send `{ id, method, params }` with flat parameters and optional `sessionId` alongside method fields. `listDiagnostics` also accepts legacy nested `filters`. Check `ok` and read `result` or `error.code`. [Complete stdio example](skills/rstool-runtime/EXAMPLES.md#stdio-плоские-params).

## Typed client example

Run:

```bash
npx tsx node_modules/@rsconcept/rstool/examples/agent-client.ts
```

File: [`examples/agent-client.ts`](examples/agent-client.ts)

## Contract 4 migration

rstool 3.0.0 requires an existing current session for reads, analysis, exports and evaluation. Previously these calls could create an empty session implicitly. Call `ensureSession()` or `createSession()` first, or pass an existing session ID. `applySchemaPatch` retains its documented creation path. `NO_CURRENT_SESSION` and `SESSION_NOT_FOUND` are exported `RSToolError` codes and are preserved by stdio/MCP. Ordinary library/stdio hosts do not gain HTTP account storage tools.

Evaluation and recalculation now return `statusName` alongside numeric `status`. `success` reports technical evaluation success; check the status, value and supplied model bindings before drawing conclusions. X/C basic bindings are label objects such as `{"0":"one","1":"two"}`, not arrays of labels. MCP object results include `structuredContent` as well as compatible text; errors include a structured code and message.

## Trusted computation hosting

`@rsconcept/rstool/hosting` exports `HostedRSToolAgent` and `ExecutionSnapshot` for transport hosts. Capture only invocation source sessions, seed a transient in-memory agent, then commit its completed snapshot through the original authoritative agent. The commit compares all sources and the original selection before changing one session, preserving lifecycle, quota and atomic persistence rules. This is a trusted integration API, not an additional language method or a remote snapshot/filename input.

### Trusted storage lifecycle hooks

A trusted host can set synchronous `RSToolAgentOptions.sessionLifecycle` hooks for persisted sessions. Use `beforeCreate` before saving, `created` after saving and `access` before cache or disk lookup. Reject access to expired sessions. Optional `beforeWrite(sessionId, serializedBytes)` can reject an oversized envelope before persistence or cache publication, preserving the previous model.

The optional `onEviction` binding clears the cached session and its in-memory selection. The HTTP MCP host clears the persisted pointer before removal. Keep one process in charge of storage, enforce concurrency limits and keep secrets out of errors.

The [MCP HTTP host](https://github.com/IRBorisov/ConceptPortal/blob/main/rsconcept/rstool-mcp/HTTP.md) manages account quotas, retention, storage tools and child-process cancellation. Standalone HTTP RPC limits payload sizes and computes in-process.

## License

MIT
