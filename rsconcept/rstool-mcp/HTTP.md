# Streamable HTTP service

`rstool-mcp-http` hosts the existing rstool tool catalog over Streamable HTTP. Use it when MCP clients on several machines need a centrally managed runtime. `rstool-mcp` remains the local stdio entry point.

This single-process service uses bearer credentials. Optional Portal integration adds encrypted personal and project connections, an account page and OAuth authorization through Portal. [Portal integration](PORTAL.md)

## Configure the service

The CLI requires a protected credentials file outside the repository. Its JSON shape is:

```json
[
  { "subject": "user-id", "token": "<random-256-bit-token>" }
]
```

Replace the placeholder with a cryptographically random token. Tokens must contain at least 32 non-whitespace characters. Never commit this file or print its contents. Give each person a stable subject and separate credentials; never use one shared administrator token. Multiple different tokens may map to the same subject for rotation. The file is loaded at startup, so restart the service after changing it or revoking a credential. The verifier stores token hashes in memory.

For a client that only supports an MCP URL and bearer token, add `"projectId": "my-project"` to that client's credential entry. Configure the token in the client project's private MCP settings and share that configuration across its chats. Provision a distinct token for each subject and project. The host uses the `projectId` from the verified token on every request. An embedded host can instead derive `{ subject, projectId }` in `verifyToken` from trusted client authentication and expose the user's authorized project IDs through `portal.projectsForSubject`. Use the same membership authority for both. Project IDs follow the workspace-name character rules below.

| Environment variable | Meaning | Default |
| --- | --- | --- |
| `RSTOOL_HTTP_TOKENS_FILE` | Absolute path to the credentials JSON | Required |
| `RSTOOL_PERSISTENCE_DIR` | Private durable root for rstool workspaces | Required |
| `RSTOOL_HTTP_HOST` | Bind address | `127.0.0.1` |
| `RSTOOL_HTTP_PORT` | Listening port | `8093` |
| `RSTOOL_MAX_SESSIONS_PER_ACCOUNT` | Maximum stored sessions across all workspaces for one subject | `20` |
| `RSTOOL_MAX_SESSION_BYTES` | Serialized session envelope, including diagnostics and revisions | `2097152` |
| `RSTOOL_MAX_COMPUTE_WORKERS` | Maximum concurrent disposable processes across all subjects | `2` |
| `RSTOOL_COMPUTE_TIMEOUT_MS` | Computation wall-clock deadline, including process startup | `10000` |
| `RSTOOL_COMPUTE_HEAP_MB` | Child V8 old-space heap ceiling, not a whole-process RSS limit | `128` |
| `RSTOOL_MAX_COMPUTE_RESULT_BYTES` | Serialized computation result ceiling | `4194304` |
| `RSTOOL_SESSION_RETENTION_SECONDS` | Stored-session inactivity lifetime, renewed on access | `2592000` (30 days) |
| `RSTOOL_HTTP_ALLOWED_HOSTS` | Comma-separated permitted Host hostnames, without ports | `127.0.0.1,localhost,[::1]` |

Once configured, start `rstool-mcp-http`, or use `pnpm --filter @rsconcept/rstool-mcp run start:http` from a source checkout. Install a pinned package version. The CLI stops accepting requests and drains active requests on SIGINT/SIGTERM.

The service account needs exclusive read/write access to the persistence root and read access to its credential file. Use restrictive filesystem permissions and back up the persistence root. Schema contents, current-session pointers and diagnostics use rstool's file persistence. Each JSON file is flushed to a private temporary sibling and atomically replaced; a failed write leaves its previous target intact. The schema file and current-session pointer are separate commits, not a transactional database or a power-loss durability guarantee. MCP transport IDs are ephemeral, while normal service restarts preserve schema workspaces.

## Connect clients

Configure a Streamable HTTP MCP client with:

- URL: `https://mcp.example.com/mcp/my-task`
- Header: `Authorization: Bearer <your-token>`

The hostname is illustrative. For local development, use `http://127.0.0.1:8093/mcp/my-task`. Production requires HTTPS at the reverse proxy. No credentials belong in the URL.

`my-task` selects a durable workspace belonging to the authenticated subject and, when present, the authenticated project. Names are 1 to 64 ASCII letters, digits, dots, underscores or hyphens, beginning with a letter or digit. `/mcp` selects `default`. Use a different task name for each independently active agent. The server hashes the workspace identity to choose a directory. Project-scoped workspaces share the existing stored-session quota per account.

For OAuth, choose an explicit workspace URL such as `/mcp/my-task`. Each workspace route has its own OAuth audience. `/mcp` and `/mcp/default` select the same stored workspace with distinct OAuth audiences. [OAuth configuration](PORTAL.md#oauth)

After initialization, the client sends the returned `Mcp-Session-Id` on each subsequent POST/DELETE. Authentication is checked again on every request. A session ID from another subject, project or workspace returns 404. Referencing another workspace's rstool session, including as a synthesis source, cannot load its files.

One workspace permits one live MCP connection. A second initialization returns 409, including two agents using the same person's credential. This prevents independently cached copies or current-session pointers from overwriting each other. Requests within that connection and tool invocations inside a JSON-RPC batch are serialized. A failed asynchronous operation completes its rollback before the next tool starts. This is exclusive ownership, not collaborative editing or optimistic merging.

Send MCP DELETE to release a transport lease when finished. Closing the local client connection alone leaves the lease until idle expiry. After DELETE, transport expiry or a service restart, initialize a new MCP connection at the same URL and use `get_current_session` to resume a schema still within its storage retention period. Do not reuse an expired transport ID. Deleting a transport does not delete schema data.

## Recover a lost connection ID

When a client dies between requests and loses its MCP session ID, initialization still returns 409. It never silently replaces a healthy client. An authenticated caller can explicitly disconnect its own idle lease without the old ID:

1. `GET /mcp/my-task/connection` with the normal bearer credential. It returns `state=connected|draining|disconnected`, `busy`, `idleSeconds` and an opaque `ETag` header for a present lease. No transport ID or credential is returned. Reads do not renew activity or retention.
2. After deciding to disconnect that client, send `DELETE /mcp/my-task/connection` with `If-Match` copied exactly from the ETag. No request body is accepted. Success is 204. A changed revision, missing precondition, busy or draining lease returns 409; an absent lease returns 404.
3. Initialize a new MCP connection at the original workspace URL. Saved schemas remain available. This is transport recovery, never deletion of stored models or automatic retry of uncertain mutations.

Use `/mcp/default/connection` for the default workspace. An OAuth bearer must be issued for `/mcp/default` to use that management route. Both routes use the same Host, Origin and subject/workspace checks as MCP. The opaque revision changes on every admitted MCP request and tool start/completion, even within one clock tick. A resumed client invalidates an earlier recovery snapshot. Confirm with the other client before explicitly releasing an idle connection. A lost transport ID alone does not indicate whether the original client is still active.

The HTTP response deadline starts when the listener receives a request, including authentication, management and Portal account routes. An incomplete MCP request body, interrupted response or `requestTimeoutMs` deadline closes that lease to new work and closes its HTTP responses. Tools queued behind a running tool cannot start after draining begins. Every actual tool invocation, including Portal and storage/metadata tools, keeps ownership until it settles, independently of the HTTP handler. A lease with a non-cancellable asynchronous operation stays draining and consumes its session slot; it is never replaced by a second mutable agent. HTTP deadlines bound connections, not the duration of external side effects. Inspect Portal after an interrupted write.

Account responses obey the same deadline. Closing them does not cancel a bound-key change or an approved Portal operation already accepted, including one queued for the bound credential. The host tracks actual account handlers until settlement, without closing unrelated MCP leases or removing credential bindings. `service.close()` waits for these handlers and actual tool drain before resolving, so an embedding host must await it before reusing the persistence directory. Heavy RS operations run in disposable child processes with a computation deadline. Shutdown kills those children and discards uncommitted results. A non-cancellable external Portal operation can still delay shutdown. The host must remain the only persistence owner; computation children use detached in-memory snapshots and never open the persistence root.

## Limits and errors

The programmatic `createRSToolHttpServer` factory accepts:

| Option | Default | Effect |
| --- | --- | --- |
| `maxSessions` | 32 | Maximum active workspace/transport leases, including initialization |
| `maxStoredSessionsPerAccount` | 20 | Total stored sessions across all workspaces belonging to one subject |
| `maxSessionBytes` | 2 MiB | Maximum serialized persisted session envelope; rejected writes preserve prior state |
| `maxComputeWorkers` | 2 | Global concurrent disposable child processes; excess calls fail without a queued job |
| `computeTimeoutMs` | 10 seconds | Child wall-clock budget including startup; killed before any result can commit |
| `computeHeapMb` | 128 MiB | Child V8 old-space ceiling; retain an OS/cgroup memory limit for the service tree |
| `maxComputeResultBytes` | 4 MiB | Maximum serialized result accepted from a computation |
| `sessionRetentionMs` | 30 days | Remove stored sessions after inactivity, including cached sessions |
| `sessionCleanupIntervalMs` | 1 minute | Background scan; access and creation also enforce expiry |
| `idleTimeoutMs` | 30 minutes | Release leases with no queued/in-flight requests after inactivity |
| `maxRequestBodySize` | 4 MiB | SDK limit before JSON parsing |
| `requestTimeoutMs` | 120 seconds | Close stalled HTTP responses and drain their workspace lease; does not forcibly stop running tool code |
| `maxPendingRequests` | 8 per workspace | Bound queued and in-flight HTTP requests |
| `authenticationTimeoutMs` | 5 seconds | End a stalled credential check with 503 and abort its optional cancellation signal |
| `allowedHosts` | Loopback hostnames | DNS rebinding protection |
| `allowedOrigins` | Empty | Reject requests carrying an untrusted Origin header |

Native timer options `requestTimeoutMs`, `authenticationTimeoutMs` and `sessionCleanupIntervalMs` must not exceed 2147483647 milliseconds; oversized values fail startup instead of becoming 1 ms timers. Count limits and stored-session retention keep their existing ranges.

401 means credentials are missing or invalid; 404 means the route/session is unavailable to this identity; 409 means the workspace is already connected; 413 means the body is too large; 429 means the workspace queue is full; 503 means authentication timed out, the active-session limit is reached or the service is stopping. Invalid initialization or an initialize response interrupted before write completion does not retain a lease. An interrupted response on an existing transport drains its lease; inspect the remote outcome before retrying any write. Tool-level rstool errors retain their existing MCP `isError` result.

MCP responses use JSON and MCP GET returns 405 because server-initiated SSE is not provided. Optional Portal account routes serve HTML/JS/CSS and authenticated settings APIs; see [Portal publication](PORTAL.md). The service does not enable browser CORS or trust forwarded identity headers.

Schema patching, expression analysis, import, model binding, evaluation, recalculation, ordering and synthesis run in separate disposable Node processes. Each child receives only the referenced session snapshots and an allowlist of basic runtime environment variables. It receives no Portal publisher, credential variables or persistence path. The parent terminates the child before comparing all source snapshots and committing at most one changed session. Stale results, cancellation, process failure, size rejection and timeouts do not commit the staged model. Successful source access can still renew retention.

This is process/resource isolation, not an OS security sandbox: a child retains the service UID's underlying rights. V8 old-space limits do not cover all native allocations or total process RSS. Keep service-level memory/CPU limits covering descendants and restrict access to intended users. Lightweight reads and serialization remain in the parent, bounded by the persisted model limit. There is no cross-process storage lock or worker persistence writer.

The trusted factory option `isolateComputations: false` supports embedding and process-local test instrumentation. The CLI never exposes it. It removes computation time/heap isolation, while session write limits still apply.

## Reverse proxy and process ownership

Keep the HTTP listener on loopback behind an internal HTTPS reverse proxy. Forward the original allowed Host, Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, ETag and If-Match headers. Add the proxy hostname to `RSTOOL_HTTP_ALLOWED_HOSTS`; forwarded Host/User headers are not used for authentication. Restrict the route to the intended LAN/VPN access. This package does not change firewall, DNS, TLS or systemd configuration.

Run exactly one service process for a persistence root. Do not use cluster/PM2 multi-worker mode, load-balance replicas over the same root, or run stdio against its workspace directories. The lease registry and serialization queue are process-local. A later shared-storage design needs cross-process locking or transactional revision checks.

For an existing identity provider, embed `createRSToolHttpServer` and supply `verifyToken`. It must validate the credential, issuer, audience, expiry and applicable access policy, returning a stable subject only on success. The optional second argument is an AbortSignal that is aborted when verification times out; use it to cancel network calls. The deadline ends the HTTP request even if the verifier ignores cancellation. Do not accept a caller-supplied subject header or forward the incoming credential to Portal. OAuth discovery and authorization flows are outside this HTTP service.

## Stored-session quota and retention

Stored rstool sessions are distinct from MCP transport leases. Quota is per authenticated subject across all workspaces, persists across restarts, and also covers imports and implicit creation. Replacing an existing session ID does not consume an additional slot. A lower configured limit preserves existing sessions and rejects further creations until usage drops below it; the host never evicts a non-expired session just to admit another one.

Successful reads, edits, evaluations and exports renew the storage inactivity clock. Pings, connection status checks and a live transport do not. Client-supplied creation/update timestamps are not used as retention clocks. During an in-flight tool invocation, its workspace is pinned against background expiry. An expired session cannot be revived from a cached library instance. A sweep removes the session JSON and its access metadata and clears its persisted/in-memory current selection. `get_current_session` then returns null and `ensure_session` can explicitly create a new session; calls referencing the removed ID still fail. Do not treat a newly created empty session as recovery of expired data. Pending Portal approvals for an affected live workspace are invalidated. Session state, diagnostics and revisions are removed together; encrypted Portal credentials are unaffected.

All quota, retention and computation CLI settings require positive safe integers. Computation timeout must also fit the native timer range. Seconds must also convert to safe integer milliseconds. Invalid values fail startup. The embedded factory uses millisecond options. This policy requires exclusive single-process ownership of the root, just like session persistence itself. A sweep runs every minute and before creation; persisted access checks reject expiry without waiting for the timer. Long-running synchronous work can delay timers.

Failures are MCP tool results with `isError: true`; both JSON text content and `structuredContent.error` contain a stable `code` and a safe `message`:

| Code | Meaning / recovery |
| --- | --- |
| `SESSION_LIMIT_REACHED` | Includes `limit`, `count`, and `retryAfterSeconds` until the earliest current expiry, if no sessions are used again. Inspect get_session_storage_config and list_stored_sessions, then reuse a suitable working session or release a completed temporary session after verifying its full export and revision. Other accounts remain available. |
| `SESSION_EXPIRED` | The referenced session just expired and was removed. Includes `retentionSeconds`. Create a new session or import a separately saved export. |
| `SESSION_NOT_FOUND_OR_EXPIRED` | Unknown, foreign-workspace, or previously removed session ID. No cross-account existence information is disclosed. |
| `SESSION_STORAGE_MIGRATION_REQUIRED` | Legacy workspace owners have not all been indexed. An administrator must finish the ownership migration before any new session can be admitted without undercounting. Existing sessions remain accessible. |
| `SESSION_STORAGE_UNAVAILABLE` | Storage metadata is unavailable or invalid. No quota bypass is allowed; contact the operator. |

The retry hint is not a reservation: subsequent use of existing sessions may move expiry later. These are stored-session tool errors, not HTTP 429 transport backpressure. HTTP metadata failures during connection setup return 503. Ordinary unconfigured library/stdio use has no storage quota or TTL; the HTTP host installs trusted storage lifecycle hooks.

### Existing persistence roots

Back up the root and stop every process using it before offline administrative indexing. Legacy workspace hashes cannot be reversed into subject/workspace names, so the service does not guess their owners. Each successful authenticated workspace connection claims its own namespace; remaining unowned legacy directories containing sessions cause new creations to fail closed with `SESSION_STORAGE_MIGRATION_REQUIRED`.

An operator can index a known workspace without changing its contents:

```sh
rstool-mcp-session-index --persistence-dir /srv/mcp-state --subject employee-1 --workspace project-a
```

For a legacy hash whose owner has been independently established, use `--namespace <64-character-sha256>` instead of `--workspace`. Do not assign an unknown namespace to an arbitrary user. Run as the service account so ownership remains correct. Existing owner metadata cannot be reassigned by this command. First indexing gives legacy sessions a full retention period starting now; repeating indexing or reconnecting does not reset established clocks. Neither indexing nor a quota reduction deletes existing sessions. Restart the service only after ownership mapping and configuration have been reviewed. Once retention is enabled, expired sessions are deleted, so backups and exported sessions are the recovery path.

The private `.lifecycle` directory in each workspace holds only an account hash and server-controlled per-session access clocks. Keep it together with the session files during backup/restore. Do not edit metadata while the service runs; missing metadata is initialized for legacy data, while corrupt or conflicting metadata fails closed. The index command prints neither session payloads nor credentials.

Retention metadata writes are coalesced within each hosted invocation, with the latest access clock durably flushed before the result is returned. A failed replacement lifecycle write restores the prior session envelope; ordinary session-file and current-pointer failures are returned as sanitized hosted storage errors. Cleanup isolates per-workspace failures and continues with healthy workspaces. New creation still fails closed for accounts whose stored count cannot be safely established; if owner metadata itself is unreadable, ownership cannot be assumed.

Publication preparation and approval validate source retention using current time, independently of a longer-running invocation pin. An expired source invalidates pending proposals before publication can start. A source that is still valid can be read and renewed as part of approval. Retention does not attempt to roll back a publication that was already sent while valid.

The offline index command rejects missing targets and options used as missing values. An existing empty workspace is reported as empty without claiming that session clocks were created. Unexpected or invalid JSON is not enrolled for deletion and causes a safe storage error. Restore old backups offline and export needed sessions before starting a retention-enabled host if their saved access clocks are already expired.

To index a project workspace by name, supply `--project-id` with its trusted project ID in addition to `--subject` and `--workspace`. The existing owner record preserves the project during hash-only reindexing.

## Agent self-service for account storage

Hosted initialization instructions include the effective per-account maximum and inactivity TTL. These account-management tools exist only on HTTP; they do not change the ordinary library/stdio tool catalog. `list_methods` returns the complete MCP catalog, including configured integrations.

| Tool | Purpose | Safety metadata |
| --- | --- | --- |
| `get_session_storage_config` | Effective limits, cleanup cadence, safe transport limits and this account's stored/available counts | Read-only; no credentials, filesystem paths, model contents or TTL renewal |
| `list_stored_sessions` | Oldest-used-first metadata across the current project's or personal scope's workspaces, with bounded pages | Read-only; no TTL renewal |
| `delete_stored_session` | Explicit compare-and-delete of exactly one listed session, freeing one stored slot | Destructive; agent-managed cleanup with verified export and exact revision |

Configuration uses `limits.maxSessionsPerAccount`, `limits.retentionSeconds`, `limits.cleanupIntervalSeconds`, `usage.storedSessions`, and `usage.availableSlots`. If ownership migration is incomplete, `usage.status` is `migration_required` and available capacity is unknown (`null`), not a guessed free count. Unavailable metadata produces `usage.status=unavailable`. No current usage counts from other accounts are exposed.

The account quota and aggregate usage include personal and project workspaces. A credential can list and delete sessions only in its own scope. If that scope has no session to release, the owner can free a slot from the relevant project or personal scope.

List accepts `limit` (default 20, maximum 100) and a returned opaque `cursor`. Each entry has an opaque `sessionRef`, exact `sessionId`, opaque workspace ID and its name when known, bounded title/alias with truncation flags, item count when readable, server `lastUsedAt`/`expiresAt`, and separate `current`, `connected`, `busy`, and caller-workspace flags. It also returns a `revision` and deletion eligibility flags. Models, comments and expressions are not returned. Workspace names missing from legacy metadata remain unknown until a verified connection or offline name-based indexing establishes them.

Pagination is oldest-first with stable identity tie-breaks. `SESSION_LIST_CHANGED` means the set/order or recorded activity changed while paging: restart without a cursor. Connected/busy state may change between responses. Compare-and-delete independently checks the current payload/activity revision immediately before deletion. Each saved envelope is bounded by `maxSessionBytes`. Oversized legacy payloads are not loaded for model access or listing; list marks them `overSizeLimit=true`, with `readable=false` and no model metadata. They remain explicitly deletable, or can be exported offline by an administrator. Their deletion revision uses file identity, size and modification metadata instead of payload bytes. Oversized legacy files without lifecycle metadata are registered using bounded filesystem metadata without reading the payload. They are excluded from automatic expiry, with `expiresAt=null`, until exported/reduced or explicitly deleted. Agent cleanup must preserve a verified export before deletion; inability to read an oversized model is not evidence that it is disposable. The host never truncates or silently deletes oversized models.

The agent manages temporary-session lifetime and releases completed task sessions after saving and verifying their full exports; it does not ask the user to manage or confirm routine cleanup. At `SESSION_LIMIT_REACHED`, reuse a suitable working session or inspect config and list for completed temporary sessions. Never select a session merely because it is oldest or unnamed, and preserve sessions needed by ongoing work. `confirm=true` is technical call intent supplied by the agent, not a user-confirmation workflow. Bind the verified export to the deletion revision using the [runtime procedure](../rstool/skills/rstool-runtime/REFERENCE.md#управление-сохранёнными-сессиями-http-mcp); exporting itself changes activity, so comparing a pre-export list revision directly with a post-export revision is insufficient.

```json
{
  "sessionRef": "<copy exactly from list_stored_sessions>",
  "expectedRevision": "<copy that entry's revision>",
  "confirm": true,
  "allowCurrent": false
}
```

Pass the object to `delete_stored_session`. References include both workspace and session identity because import may preserve the same session ID in multiple workspaces. The host rechecks the authenticated owner, busy state and revision without an await before deletion. The revision covers payload bytes, server activity generation/time, current selection and busy state. A reference listed while busy must be refreshed after that operation completes. Every model-access invocation changes activity generation, even at an unchanged clock timestamp, so a same-clock read or edit/import ABA invalidates an old selection. Listing/config do not change it.

| Error | Recovery |
| --- | --- |
| `SESSION_BUSY` | Another model invocation is using the target workspace; wait and refresh the list |
| `SESSION_CHANGED` | The selected session was changed or used; refresh and decide again |
| `SESSION_IS_CURRENT` | Deleting this workspace's selection requires explicit `allowCurrent=true`; only use it when intending to discard that selection |
| `SESSION_DELETE_CONFIRMATION_REQUIRED` | The agent supplies `confirm=true` after selecting the exact entry and verifying its export; no user-confirmation step |
| `SESSION_NOT_FOUND_OR_EXPIRED` | The reference is absent, removed, expired or not owned by this account; inspect current config/list |

Deletion clears data, diagnostics, revisions, cached state and current selection, and invalidates pending publication drafts in the affected workspace. It does not disconnect the personal Portal key or roll back publication already dispatched while valid. Non-current sessions in another workspace can be selected, but a busy target cannot be removed. Management calls themselves are not treated as model-operation pins, so they can delete an explicitly selected current session without deadlocking on their own call.

The pre-delete publication check is not atomic across a workspace: revision and busy checks protect the selected session, while another preparation can complete after the check. Inspect `workspacePublicationsInvalidated` and `cleanupWarnings` in the deletion result and recreate any still-needed preparation; do not reuse acceptance of an invalidated publication summary.

Success returns `deleted=true`, `freedSlots=1` and updated account usage. The payload unlink is the commit point. If later metadata/cache/publication/workspace cleanup fails, success remains explicit and `cleanupWarnings` explains required follow-up; the service retries orphan timestamp cleanup. Do not choose a second deletion to compensate for such a warning. A timeout or lost response can also leave an unknown outcome: inspect config/list before attempting anything else. Repeating the same delete is not advertised as idempotent; it can return not-found or stale-revision.

Empty disconnected workspaces are pruned after invalid initialization, closing an empty lease, deleting their last session, or expiry of their last saved session. Pruning removes only known metadata and never recursively deletes directories or model payloads. Busy, connected and unrecognized-content directories are preserved. This prevents normal authenticated empty-workspace churn from accumulating permanent directories; it is not a general request-rate or per-model-byte budget.

New hosted session IDs are limited to 250 UTF-8 bytes before persistence, preventing oversized filenames from exposing native filesystem errors. Existing IDs remain addressable for listing/deletion. This does not impose a new global ID byte limit on unconfigured Windows/library persistence. Hosted storage errors also sanitize filesystem failures by code and path/syscall indicators, including aggregated errors.


MCP 2.0 uses rstool 3.0 / contract 4.0: only explicit create/ensure/import and schema-patch creation can consume new slots. Reads, analysis, exports and evaluation require an existing session and return `NO_CURRENT_SESSION` when none is selected. Call `ensure_session` or `create_session`; storage config/list tools remain available without creating a model. This change applies equally to library and stdio use. See the [migration notes](../rstool/README.md#contract-4-migration).

The offline index CLI accepts `--subject=--employee` for an identity beginning with two dashes. In ordinary separated arguments, an option cannot stand in for a missing value. Unknown and duplicate options remain invalid.

## Computation failures and deployment

`get_session_storage_config` includes `limits.maxSessionBytes` and a `computation` object with effective isolation, concurrency, timeout, old-space and result limits. Remote arguments cannot raise these limits or select a child executable.

| Error | Meaning and recovery |
| --- | --- |
| `COMPUTE_CAPACITY_REACHED` | No job started; wait for capacity before an intentional retry |
| `COMPUTE_TIMEOUT` | Child exceeded its deadline and was killed; staged model was discarded |
| `COMPUTE_CANCELLED` | Client cancellation, shutdown or a closed workspace discarded the result |
| `COMPUTE_RESOURCE_LIMIT` / `COMPUTE_PROCESS_FAILED` | Child crashed, exhausted resources or failed to start; inspect limits and input |
| `SESSION_TOO_LARGE` | Envelope exceeds the configured byte cap; reduce input or export an oversized saved model offline |
| `COMPUTE_RESULT_TOO_LARGE` | Result exceeds the response cap; staged mutation was discarded |

Never repeat an unchanged failing computation automatically. A lost HTTP response can still hide a successful commit; inspect current state before retrying.

Build and ship `dist/compute-worker.js` with every HTTP release. The compiled library and CLI resolve this entry through the package's own export, including from `dist/bin`. Publish the rstool hosting subpath before the MCP release. Deploy the Portal migration and backend before the updated key-policy UI and MCP adapter. Existing keys retain their `read` and `write` permissions and expiration. New UI keys default to read-only with a 90-day expiry. Public reads work anonymously; invalid supplied credentials fail authentication rather than downgrading to anonymous access.
