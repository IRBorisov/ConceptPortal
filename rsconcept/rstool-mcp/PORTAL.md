# Portal publication and private credentials

Optional integration for the HTTP host. The unconfigured HTTP service and stdio catalog are unchanged. Publication replaces an existing owned schema; it does not move objects or change access policies. Creation tools add empty objects as described in [Create and inspect library items](#create-and-inspect-library-items). Deploy the backend endpoints in this release before enabling it.

Portal REST supports `POST /api/agents/rsforms` to create a schema at its target `location`, with optional contents in the same transaction. Use the prepared publication flow to replace an existing schema after the user accepts its change summary. Account credentials stay in the MCP host. A separately authorized REST client can call the Portal API directly. [New schema creation](../rstool/docs/PORTAL-PUBLISH.md#новая-кс)

## Access and current publishing tools

Use portal_preflight before a protected operation. It checks Portal identity and metadata access, and can ask Portal to confirm edit or publication rights. Choose audience public for anonymous reads. The protected binding belongs to the authenticated user and project. See [diagnostic codes](../rstool/docs/PORTAL-READ.md#проверка-доступа-до-записи).

Roll out the Portal migrations and API first, followed by rstool 3.3 and the MCP 2.10 adapter. The prepared flow checks the API's `mutation_receipts` capability. MCP 2.10 deprecates `portal_publish_schema(targetId)` and retains it for 2.x callers. Remove it in MCP 3.0 after confirming that clients have migrated to the prepared flow. Portal retains committed receipts for the lifetime of the account and checks current read access on lookup. [Receipt protocol](../rstool/docs/PORTAL-PUBLISH.md#квитанции-и-повтор-запроса)

## Host configuration

All five settings are required together:

| Variable | Meaning |
| --- | --- |
| `RSTOOL_PORTAL_ORIGIN` | Fixed HTTPS API origin, for example `https://api.portal.acconcept.ru`, without a path |
| `RSTOOL_PUBLIC_ORIGIN` | Exact HTTPS browser origin, for example `https://mcp.example.com`, no trailing slash |
| `RSTOOL_PORTAL_VAULT_DIR` | Private writable directory separate from rstool workspace storage |
| `RSTOOL_PORTAL_MASTER_KEY_FILE` | Path to exactly 32 random binary bytes, provisioned outside Git |
| `RSTOOL_ACCOUNT_TOKENS_FILE` | Protected JSON credentials for human settings/approval access, separate from agent MCP tokens |

Keep the master key outside the vault and ordinary application backups. Deliver it with systemd encrypted credentials or an equivalent secret manager. An illustrative systemd override is:

```ini
[Service]
LoadCredentialEncrypted=portal-master-key:/etc/credstore.encrypted/rstool-portal-master-key
Environment=RSTOOL_PORTAL_MASTER_KEY_FILE=/run/credentials/rstool-mcp.service/portal-master-key
StateDirectory=rstool-mcp rstool-portal
```

Provision the encrypted credential using `systemd-creds` and an independent 32-byte random key. Select host-secret/TPM binding for the actual machine. This is not an installer or a recovery procedure. Never use a password, API key, MCP token or public example value as the master key.

Personal and project credentials use AES-256-GCM, fresh random IVs, authenticated binding to their owner and scope, atomic replacement and mode-0600 files in a mode-0700 directory. Provision correct ownership; permissions of an existing directory are not automatically repaired. Workspace JSON contains no Portal credentials. Environment variables contain paths, not secret values.

CLI startup resolves configured paths, rejects overlapping vault/workspace directories and refuses master/human/service credential files inside either data tree. Runtime secret inputs must be regular files of bounded size; Unix group/other access bits are rejected for ordinary credential files. Linux systemd ACL credentials with mode 0440 are also accepted when they are root:root-owned, read-only, and immediate children of the canonical CREDENTIALS_DIRECTORY under /run/credentials. That directory must itself be root:root-owned, non-writable and inaccessible to other users. The access ACLs of both file and directory must grant access only to root and the current service UID, with no owning-group, named-group or other-user grants. The host reads only POSIX ACL metadata using isolated `python3` from the trusted service PATH (standard library, no external Python packages); Python is required only for this Linux ACL exception. Missing ACLs or an unavailable reader fail closed. The ACL read mask is not treated as ordinary shared-file access. This exception does not accept files elsewhere, writable credentials, world access or symlinks escaping the protected store. Human and agent token audiences must be disjoint. A configuration error is reported without file contents or secret values.

Encryption protects stored records, not a compromised process or root. The service can decrypt the keys it uses. A full VM backup containing the host secret and encrypted master credential can expose the vault too. Agree on encrypted off-host backup and separate key recovery. Losing the master key requires recovery or re-enrollment. Master-key rotation/re-encryption is not automated in this release.

## Connect a personal key

Visit `https://<MCP host>/portal/account` yourself, outside the agent chat. The proxy must forward this page, `/portal/account.js`, `/portal/account.css` and `/portal/api/*`, as well as `/mcp`, to the same loopback host. Add the public hostname to the allowed Host configuration. Do not log Authorization or credential request bodies.

Enter your separate human account token on the page. It is issued to the person, never configured in the agent. The account credential file uses the same `[{"subject":"stable-user-id","token":"<random-token>"}]` shape and 32-character minimum as MCP credentials. CLI startup refuses overlapping human/agent tokens or an account subject absent from the MCP identity list. Programmatic hosts must provide an independent `verifyAccountToken` verifier and keep token audiences disjoint.

Its authenticated subject determines whose settings you can manage. Each person must have a distinct subject; intentionally sharing a subject shares the Portal binding. Create a dedicated Portal API key in your Portal profile, enter it in the personal key field, and check the displayed Portal account name. The host verifies it using `GET /api/agents/me`.

The encrypted key cannot be fetched back, selected by another subject or read by an MCP tool. The page uses no localStorage/cookies for credentials and clears input fields after reading them. Reload clears the human token held in memory. Disconnect removes the binding and outstanding approvals but does not revoke the original Portal key: revoke it in the Portal profile too. Replacing the key also invalidates approvals, including on an already-open MCP connection.

Public data reads require no Portal key. In the Portal profile, choose **Read only** for inspection or **Read and write** for creating, editing, and publishing schemas. The account page displays bound-key policy. Portal enforces scopes, expiration and object permissions on every request. The delegated alternative is documented below.

## Connect a project

Configure the MCP connection in the AI client's project settings so its chats use the same authenticated project. Use trusted client identity or a project-scoped bearer token as described in [HTTP configuration](HTTP.md#configure-the-service). Give concurrently active chats different MCP workspace names. The workspace URL selects rstool storage. Verified authentication selects the Portal connection for the user and project.

1. From any project chat, call `portal_connection_status` and open its `connectionPage`. Sign in with the separate human account token, verify the selected project, and enter the Portal API key in the protected form.
2. From another chat in the project, call `portal_connection_status` to verify the connected account and scopes. Use the Portal tools normally. Each operation keeps its own approval requirements and Portal checks the key and target permissions on every API request.
3. To replace or disconnect the key, select that project on the same account page. The next operation in any chat uses the new connection state. An operation already sent to Portal can complete. Revoke the original key in Portal if it must stop working outside this connection too.

Each project binding belongs to one authenticated user. A separate personal binding, another project or another user's binding never supplies the key. The status returns the safe account and key policy, and reports `not_connected`, `key_expired`, `key_invalid_or_revoked` or `portal_unavailable` when appropriate. Management on the account page is restricted to the projects associated with the authenticated human account by the host.

## Create and inspect library items

Configured HTTP hosts expose `portal_create_schema`, `portal_create_model` and `portal_create_oss`. They create **empty** library objects through the active personal or project connection. Required arguments are `requestId`, `title`, `alias`, `location` and `accessPolicy`; `description` is optional. Model creation also requires `schemaId` of an existing readable conceptual schema.

Use `portal_search_library(query, location?)` before creation to find accessible IDs, including private items. It returns the complete ID list from Portal's context search. Inspect selected matches with `portal_get_details(kind, targetId)`; do not enumerate IDs. `kind` is `schema`, `model` or `oss`. Location is a virtual library path, for example `/U/Дипломы/DEMO001`, not a separate folder object. Supply the intended access policy explicitly.

Creation requires a user connection with read and write scopes. The backend determines ownership, checks readable schema binding and location rights, applies quotas and records the mutation. Existing target-ID-scoped service grants do not authorize creation or general library search. No key or owner override is accepted by the MCP tools. Supply title, alias and description without leading or trailing whitespace: noncanonical metadata is rejected before POST because library creation trims these fields.

Choose a stable requestId and preserve the local receipts in creations/ inside the vault. Portal commits the receipt with the item. Recover the target ID with portal_get_creation_status after a lost reply. If replaying a creation, reuse the same requestId and arguments. Legacy uncertain receipts may require a library search.

Use portal_create_schema_from_session to create and initialize a new schema. Review the intended title, alias, location, access policy and contents with the user first. To finish an existing empty item, use its saved ID in the publication workflow. Verify the revision, contents and library metadata by independent readback.

## Portal tools

Only configured HTTP hosts expose:

| Tool | Behavior |
| --- | --- |
| `portal_create_schema` | Create an empty conceptual schema at the supplied location; durable request ID and independent readback |
| `portal_create_model` | Create a model linked to `schemaId`; same receipt/readback protocol |
| `portal_create_oss` | Create an empty operation schema of synthesis; same receipt/readback protocol |
| `portal_get_creation_status` | Read a durable creation receipt without replaying POST |
| `portal_search_library` | Search accessible public/private objects with the bound personal key |
| `portal_get_details` | Read full details of a selected schema, model or OSS |
| `portal_oss_create_schema` | Add an input operation with a new empty conceptual schema |
| `portal_oss_import_schema` | Add an input operation linked to an existing schema or a copy of it |
| `portal_oss_create_synthesis` | Add and run a synthesis with ordered argument operations and constituent substitutions |
| `portal_oss_update_operation` | Edit operation metadata or change arguments and substitutions |
| `portal_oss_execute_operation` | Rebuild the result of an existing synthesis operation |
| `portal_create_constituent` | Append a constituent to an editable schema, including a synthesis result |
| `portal_update_constituent` | Edit the supplied fields of one own constituent by ID |
| `portal_get_description` | Accepts only `targetId`; reads description and `time_update` through the bound key, publicly without a key, or privately with a bound read-capable key, without a local session |
| `portal_update_item` | [Edit a library card](#library-card-edits) with an exact revision and personal write access |
| `portal_set_location` | [Move an item](#moving-a-library-item) with an exact source folder and revision |
| `portal_update_description` | Accepts `targetId`, `expectedTimeUpdate`, `description`; updates only the description with CAS and independent readback, without a local rstool session or approval page |
| `portal_connection_status` | Safe account and status for the authenticated personal or project connection |
| `portal_set_model_values` | Set interpretation values on an existing Portal model using a revision guard and independent readback |
| `portal_preflight` | Check account access and object capability using metadata |
| `portal_create_schema_from_session` | Create and initialize a new schema in one transaction |
| `portal_prepare_publication` | Capture target revision, source session and change summary |
| `portal_apply_publication` | Apply the agreed `publicationId` and `digest` |
| `portal_get_publication_status` | Read the committed receipt and independently check the target |
| `portal_publish_schema` | Deprecated compatibility tool accepting `targetId` |

## Set model values

Read the model with `portal_get_details` using `kind: "model"` and read its linked schema to obtain constituent IDs. Call `portal_set_model_values` with the model `targetId`, its exact `time_update` as `expectedTimeUpdate`, and `values` containing one `{target, type, data}` entry per constituent. The host uses the [Portal interpretation format](../rstool/docs/PORTAL-MODELS.md) and checks the revision and stored values in a separate model read. A stale write is rejected. If the result is uncertain, read the model before deciding whether to retry.

## Edit an OSS graph

Graph tools use the bound personal key with read and write scopes. Portal enforces edit rights on the OSS and read rights on imported schemas. The tools work without a local rstool session. Before editing, show the user the OSS, its revision and the planned operations, then obtain explicit permission.

Portal checks current read access to the argument schemas when synthesizing. A result can be shared only with readers who can read all its sources. If a source is restricted later, readers who lose access also lose access to schemas still inheriting its contents, including in search.

1. Read `portal_get_details(kind: "oss", targetId: …)`. Use its `time_update` as `expectedTimeUpdate` for the next graph call. A concurrent edit returns a conflict. Read the revised graph and obtain acceptance for changes against that revision.
2. Use `portal_oss_create_schema` with `item_data` to add a blank argument, or `portal_oss_import_schema` with `item_data`, a Portal schema ID in `source`, and an explicit `clone_source`. An `item_data` object can include `alias`, `title`, `description` and `parent` (block ID or null). Portal places new nodes automatically. For a local argument, load it into rstool and publish it to the new input operation's `resultId` using the schema publication workflow.
3. Call `portal_oss_create_synthesis` with `item_data`, the input operation IDs in `arguments`, and an optional `substitutions` array of `{original, substitution}`. Substitutions use constituent IDs from each argument schema's Portal details. `original` is the constituent to replace. `substitution` is the one to retain. To edit or rerun the synthesis, use the affected operation ID in `target`.

All graph calls take the OSS `targetId` and `expectedTimeUpdate`. They send the latter as `X-Expected-Time-Update` and read the graph independently after writing. The result contains `targetId`, `operationId`, `resultId`, `time_update`, `verified` and the read-back `oss`. Read a resulting conceptual schema with `portal_get_details(kind: "schema", targetId: …)` to verify its contents. After a timeout or failed readback, inspect the graph before any retry. The adapter sends a mutation at most once per call.

## Append or edit one constituent

Read the schema with `portal_get_details(kind: "schema", targetId: …)`. Show the user the schema, the revision and the constituent fields to change. After explicit approval, pass that `time_update` as `expectedTimeUpdate`. Both tools need read and write access and work without an rstool session. Deploy the backend with revision checks on the constituent routes before using the tools.

- `portal_create_constituent` takes `targetId`, `expectedTimeUpdate` and `item_data`. Supply an unused `alias` and `cst_type`, for example `term`. To add a term belonging to the result of a synthesis, use that result schema's ID.
- `portal_update_constituent` also takes `constituentId` from the schema's `items`. Supply only changed fields in `item_data`. Edit an inherited constituent in its source schema, where Portal can propagate the change through the graph.

Text fields use Portal names such as `term_raw`, `definition_raw`, `definition_formal` and `convention`. Use an empty string to clear a field. The tools return the constituent, its ID and the new schema revision after an independent read. On a conflict, timeout or failed verification, inspect the schema before retrying. Rebuilding a synthesis can create a new result schema. Add its own terms after building the result and check the result ID if rebuilding it later.

## Publish a schema

Call `portal_prepare_publication(targetId)` and show its summary to the user. Include the target, source session, expected revision, metadata changes and constituent changes. If the description preview is truncated, inspect the source text before asking for approval. Pass `publicationId` and `digest` to `portal_apply_publication` in the preparing workspace within ten minutes. The adapter checks the live source export and credential. Portal checks the agreed revision and metadata while locking the item, saves one snapshot, and commits the change and receipt together.

If the source, target or credential changes, prepare and agree to a new summary. On timeout, call `portal_get_publication_status` from the same project and reread the target. A returned `state: published` confirms the committed write even when `verified: false` reports a difference from the current revision or metadata. A service grant can recover a receipt after restart if the target is still on its allowlist. Schema diagnostics do not block publishing. The account page uses the same receipt-backed publication on a compatible Portal. It can also approve drafts on older Portal versions, where receipt lookup is unavailable.

## OAuth

Portal signs users in, records their consent and issues a token for the registered MCP resource. The client connects to both MCP and Portal. The MCP server calls Portal's introspection endpoint to verify the token. Portal validates the resource against its own configuration. This path works with an MCP server on a network that Portal cannot reach.

### Connect an OAuth client

Add the workspace URL to a Streamable HTTP MCP client that supports OAuth with S256 PKCE and dynamic client registration. For the Concept deployment, an example is `https://mcp.acconcept.ru/mcp/work`. The client follows protected-resource discovery, registers directly with Portal and opens the Portal sign-in and consent page in the browser. OAuth credentials stay in the client and on the servers. After consent, use `portal_connection_status` to verify `authentication: oauth` and `connected: true`. Check the required operation on the target with `portal_preflight`.

The default MCP challenge requests `portal.read`. To enable writing, grant `read` and `write` in the Portal registration policy. The client explicitly requests `scope=portal.read portal.write`, and Portal checks consent and the user's permissions on the target. A read-only access token lasts up to 24 hours. A token that can write lasts up to one hour.

Public clients that include `refresh_token` alongside `authorization_code` in their dynamic registration can refresh access without reopening the browser for up to 30 days per token family. The client sends the refresh token to Portal's token endpoint and replaces it after every successful exchange. Portal stores its digest and checks the client, resource, and current account and policy. Replay revokes the token family. Existing authorizations and registrations can continue until expiry. To opt in, register with both grant types and authorize once. API-key connections and direct REST clients remain available where configured. [OAuth refresh-token guidance](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14)

Every client bearer has the exact MCP workspace URL as its audience. Use the same workspace URL to continue an existing task and different names for independently active tasks. `/mcp` and `/mcp/default` have distinct OAuth audiences and select the same stored workspace. Use matching accounts of the form `portal:<account ID>` in static credentials only when intentionally sharing the same workspace.

The MCP host introspects the bearer and uses a separate Portal credential for data requests. Portal enforces the active account, grant, scopes and object permissions. With several registered project labels, clients that support additional authorization parameters can send `project=<id>`. Portal checks the account and requested scopes before reusing consent. Otherwise, the user chooses on the consent page. [MCP OAuth discovery and resource requirements](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)

### Direct client registration

Use `dynamic_registration.projects` in the protected JSON file referenced by `AGENT_MCP_OAUTH_CONFIG`. The Portal publishes its RFC 7591 `registration_endpoint`. A compatible public client supplies its callback URLs to that endpoint and uses the returned `client_id` for authorization code with S256 PKCE. Portal signs the registration and validates it locally throughout the login. Registration grants no user permissions before the user signs in and consents. Portal does not retrieve publisher URLs in this mode.

For the existing RSTool MCP service use the current `mcp_origin` and `AGENT_MCP_OAUTH_SERVICE_SECRET` with this configuration.

```json
{
  "issuer": "https://api.portal.example.ru",
  "mcp_origin": "https://mcp.example.ru",
  "clients": {},
  "dynamic_registration": {
    "projects": { "rstool": { "users": "*", "scopes": ["read", "write"] } }
  }
}
```

Upgrade the RSTool MCP host to 2.12.0 first so it accepts 24-hour read-only tokens. Apply Portal migration `0009_mcp_oauth_refresh` before starting the new backend. The example allows all active Portal accounts to request write access. Use `["read"]` for a read-only profile or a numeric account list for a restricted write profile. Update `AGENT_MCP_OAUTH_CONFIG` and recreate the backend to load the policy.

The `clients` map supports software provisioned with a fixed public client ID. `dynamic_registration` takes precedence over CIMD if an earlier configuration contains both. Portal applies the configured scopes and active-account policy. Consent covers the specific resource and callback. [Dynamic client registration](https://www.rfc-editor.org/rfc/rfc7591.html)

For dynamically registered clients, revoking access in `/api/agents/oauth/grants` invalidates access and refresh tokens for the selected resource and profile. For fixed public clients with Portal delegation, revocation ends delegation immediately and the MCP bearer can open saved sessions until it expires. The periodic agent cleanup retains used refresh-token digests through the family deadline so Portal can detect replay.

### Enable write access for an existing profile

On Portal, edit the protected registration JSON named by `AGENT_MCP_OAUTH_CONFIG`. In the [Portal Compose deployment](#apply-and-verify-on-portal), use `sudoedit "$HOME/.config/concept-portal/oauth/registration.json"` as the deployment user. Under `dynamic_registration.projects.<profile>`, set `"scopes": ["read", "write"]` and keep the intended `users` policy. The profile label for the Concept deployment is `rstool`. With `"users": "*"`, every active Portal account can request the configured scopes. A list of numeric Portal account IDs limits who can choose that profile.

[Apply and verify the change](#apply-and-verify-on-portal), then start a new OAuth authorization from the MCP client with `scope=portal.read portal.write`. Check the consent page for **Read and write**. A refresh exchange uses the scopes already granted to that client. Use `portal_connection_status` to inspect the granted scopes and `portal_preflight` with `operation: write` and `audience: protected` to check a specific object. The preflight reads access metadata. The user's Portal permissions on the object govern the result.

### Other MCP servers

Register each trusted MCP server once by its HTTPS audience URL and its own introspection secret. With direct client registration enabled, compatible clients register with Portal and users sign in with their existing accounts. The client must reach both the MCP URL and Portal, and the MCP host must reach Portal's introspection endpoint.

#### Register the resource URL

In the registration JSON, replace the single-host `mcp_origin` with `resources`. Keep the issuer, client registrations and `dynamic_registration` policy. To preserve RSTool workspaces and Portal access during the switch, give the `rstool` entry its existing base URL with `/mcp`, `workspaces: true` and `portal_delegation: true`.

```json
{
  "issuer": "https://api.portal.acconcept.ru",
  "clients": {},
  "dynamic_registration": {
    "projects": { "rstool": { "users": "*", "scopes": ["read", "write"] } }
  },
  "resources": {
    "rstool": { "url": "https://mcp.acconcept.ru/mcp", "workspaces": true, "portal_delegation": true },
    "reports": { "url": "https://reports.example.ru/tools", "portal_delegation": false }
  }
}
```

Each URL is an exact audience. Enable `workspaces` to allow one named path segment after the registered URL. In that case, omit the trailing slash. Use distinct, non-overlapping audiences. The `dynamic_registration.projects` policies apply across the registered resources. Set `portal_delegation: true` only for a server trusted to call the Portal data API on behalf of users.

#### Mount the resource secrets

Put a JSON map of resource IDs to secrets in a protected file referenced by `AGENT_MCP_OAUTH_RESOURCE_SECRETS`. Use distinct randomly generated secrets with 32 to 512 non-whitespace characters. When migrating an existing RSTool host, put its current service secret under `rstool` so its host configuration continues to work. For the Concept deployment, the following command creates the map from its existing secret file and generates a separate 32-byte random secret for `reports`. It uses the existing file's owner, group and mode. Extend an existing map through your secret manager.

```bash
oauth_dir="$HOME/.config/concept-portal/oauth"
sudo python3 - "$oauth_dir" <<'PY'
import json
import os
import secrets
import stat
import sys
from pathlib import Path

directory = Path(sys.argv[1])
source = directory / 'service-secret'
permissions = source.stat()
current = source.read_text(encoding='utf-8').strip()
if not 32 <= len(current) <= 512 or any(char.isspace() for char in current):
    raise SystemExit('The existing RSTool secret is invalid for the resource registry')
target = directory / 'resource-secrets.json'
fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w', encoding='utf-8') as output:
    json.dump({'rstool': current, 'reports': secrets.token_hex(32)}, output)
    output.write('\n')
    os.fchown(output.fileno(), permissions.st_uid, permissions.st_gid)
    os.fchmod(output.fileno(), stat.S_IMODE(permissions.st_mode))
PY
```

Give the new MCP service only its own secret through the deployment's secret manager. Add the file to the existing `compose.oauth.yml` overlay by extending the `backend.environment` map, the `backend.secrets` list and the top-level `secrets` map. Use a path readable by the backend container at runtime.

```yaml
services:
  backend:
    environment:
      AGENT_MCP_OAUTH_RESOURCE_SECRETS: /run/secrets/mcp_oauth_resource_secrets
    secrets:
      - mcp_oauth_resource_secrets

secrets:
  mcp_oauth_resource_secrets:
    file: /home/prod/.config/concept-portal/oauth/resource-secrets.json
```

#### Point the MCP server to Portal

At `https://reports.example.ru/.well-known/oauth-protected-resource/tools`, publish protected-resource metadata like the following. Return the metadata URL in `WWW-Authenticate: Bearer resource_metadata="https://reports.example.ru/.well-known/oauth-protected-resource/tools", scope="portal.read"` with the unauthenticated `401` response.

```json
{
  "resource": "https://reports.example.ru/tools",
  "authorization_servers": ["https://api.portal.acconcept.ru"],
  "scopes_supported": ["portal.read"],
  "bearer_methods_supported": ["header"]
}
```

The MCP server sends the received bearer as form field `token` to Portal's `introspection_endpoint` using HTTP Basic authentication with the resource ID and secret. Include `resource` with the exact audience in the request. Require `active: true`, the expected `iss` and `aud`, a valid `exp`, and the scope for the operation before using `sub`. RSTool MCP can continue using its resource secret as a bearer credential for introspection. MCP hosts with `portal_delegation: true` use the returned `portal_token` for Portal data requests. [Token introspection](https://www.rfc-editor.org/rfc/rfc7662.html)

### Apply and verify on Portal

For the Docker Compose deployment under `~/portal`, back up the current registration JSON and Compose overlay before editing. Recreate the backend so it reloads the mounted files. Reload nginx so it resolves the recreated backend container. The backend restart can briefly interrupt Portal requests.

```bash
(
set -euo pipefail
cd "$HOME/portal"
oauth_dir="$HOME/.config/concept-portal/oauth"
oauth_compose="${PORTAL_OAUTH_COMPOSE_FILE:-$oauth_dir/compose.oauth.yml}"
sudo python3 -m json.tool "$oauth_dir/registration.json" > /dev/null
compose=(docker compose -f docker-compose-prod.yml -f "$oauth_compose")
"${compose[@]}" config --quiet
"${compose[@]}" up -d --no-deps --force-recreate backend
"${compose[@]}" exec -T nginx nginx -s reload
curl --http1.1 -fsS --retry 10 --retry-delay 1 \
  https://api.portal.acconcept.ru/.well-known/oauth-authorization-server
"${compose[@]}" exec -T backend python manage.py shell -c \
  'from apps.agents.services.mcp_oauth import configuration, registered_resources; config = configuration(); assert config is not None; print("MCP resources:", [resource.identifier for resource in registered_resources(config)])'
)
```

Check for `registration_endpoint` in the Portal metadata and the expected resource names in the last line. From the new MCP URL, complete sign-in and verify that a token for the exact audience works. Confirm that a token issued for another resource is rejected. If discovery returns `404`, check the resource URLs and secret map together. If the browser returns `access_denied` when the client requests `portal.write`, check the chosen profile's `scopes` and `users`. To roll back, restore the backed-up registration JSON and Compose overlay and rerun the same block.

### Client metadata discovery

Deployments with access to publisher URLs can instead enable Client ID Metadata Documents (CIMD). Portal displays the client and the requested permissions, validates callbacks, and requires S256 PKCE. The single-host configuration uses `AGENT_MCP_OAUTH_SERVICE_SECRET` with at least 32 characters.

    {
      "issuer": "https://api.portal.example",
      "mcp_origin": "https://mcp.example",
      "clients": {},
      "cimd": {
        "projects": {"research": {"users": "*", "scopes": ["read"]}}
      }
    }

Set `users` to `"*"` to let any active Portal account authorize a registered client in that project. Use a list of numeric account IDs for a restricted project. Each user signs in with their own Portal account. The active account, grant scopes and Portal object permissions govern each protected operation.

A client supporting CIMD with authorization code and public authentication needs only the MCP URL in its setup. Portal retrieves the client's document over direct public HTTPS and validates the document ID and callback. The connection is pinned to validated public DNS answers. Portal rejects redirects and bounds the download. HTTPS callbacks match exactly. Loopback callbacks may use an ephemeral port with the published host and path. The `clients` map can still hold explicit client IDs with their `redirect_uris` and project policies. An explicit client entry takes precedence over CIMD for the same ID.

Apply Portal migration `0008` before enabling CIMD. On the MCP host, run `rstool-mcp` 2.11.0 or later and point `RSTOOL_MCP_OAUTH_SERVICE_SECRET_FILE` to the same secret in a protected file. Route `/.well-known/oauth-protected-resource` and its `/mcp` variants to MCP. Route `/.well-known/oauth-authorization-server` to Portal. Once `cimd.projects` is configured, Portal advertises `client_id_metadata_document_supported: true`.

In the single-resource CIMD configuration, revoking Portal access in `/api/agents/oauth/grants` removes the delegated credential. The MCP bearer remains valid for opening saved sessions until it expires. Removing project membership or deactivating the Portal account ends MCP authorization.

## Explicit service identity

Optional `RSTOOL_PORTAL_SERVICE_KEY_FILE` points to a protected runtime credential, preferably delivered by `LoadCredentialEncrypted`. `RSTOOL_PORTAL_SERVICE_POLICY_FILE` points to nonsecret JSON:

```json
{ "subjects": ["explicit-service-subject"], "targetIds": [123] }
```

Replace the illustrative target with an authorized existing schema. Both settings are required together. Use a dedicated non-staff Portal account owning only the intended schemas. Listed subjects operate in service mode and are ineligible for personal or project key enrollment. Other subjects require personal keys for private reads and writes. Description editing and full publication need both `read` and `write` because the workflow verifies target details. Missing, revoked or invalid personal keys never fall back to the service key. Service identity is selected by trusted configuration, not tool arguments. Changes require restart and invalidate proposals.

Portal data requests use a fixed HTTPS origin, normal certificate validation, deadlines and bounded response bodies. The client refuses redirects and sanitizes remote errors. For OAuth, MCP sends the client token to the issuer's introspection endpoint and uses a separate delegated credential for the Portal data API. Backend audit records the actor and target. Keep request-body debug logging disabled on account and OAuth credential routes.

## Verification before deployment

Use isolated test accounts/schemas: verify cross-user isolation, missing-key behavior, secret-free responses/logs/session exports, revocation on open connections, stale-base rejection, duplicate approval, correct service target restrictions, proxy routing and restoration of both encrypted data and the separately protected master key. No production Portal writes are needed for the local test suite.


## Library card edits

Use `portal_preflight` with `operation: read`, `audience: protected`, `kind` and `targetId` to inspect the target, flags and revision.
Call `portal_update_item` with `targetId`, the unchanged `time_update` as `expectedTimeUpdate`
and only the approved fields. A personal write credential is required.

- `can_write` covers `alias`, `title` and `description`. Unlock separately before editing text.
- `can_manage` covers `owner` (active account ID), `visible` (catalog listing only)
  and `read_only`. OSS ownership and lock changes propagate to schemas with the same owner and folder.

One PATCH returns `id`, `time_update` and `cascaded` (affected child count).
A transfer may revoke access. Recheck state after conflicts or uncertain writes.
Use `portal_update_description` for schema comments requiring independent readback.

## Moving a library item

Use a personal connection with read and write scopes. Run `portal_preflight` with
`operation: read`, `audience: protected`, the item kind and ID. Check `target.can_manage`.
Copy `target.location` and `target.time_update` into the arguments of `portal_set_location`.

```json
{"targetId":42,"expectedLocation":"/U/Inbox","expectedTimeUpdate":"2026-12-01T09:00:00.123456Z","location":"/U/Project"}
```

Owners and staff can move a schema, OSS or model even when locked. Only staff may
move into `/L`. An OSS moves its result schemas with the same owner and source folder.
The tool returns only `id`, `location` and `time_update`. Access policy and revision stay unchanged.
After a conflict or lost response, inspect the current folder before deciding whether to retry.
Deploy the backend with both checks first. Older backends reject the extra fields.

## Description-only edits

`portal_update_description` uses the authenticated subject and its trusted credential. Portal applies object edit permissions and the expected description revision. For full replacement, follow the prepared publication protocol after explicit user consent.

Call `portal_get_description(targetId)` to read the current description and `time_update` with the bound key before updating. This read uses Portal read permissions and the same personal/service target grants, exposes no credential or constituent data, and creates no local model. Pass its `time_update` as `expectedTimeUpdate` to the update tool. The backend `POST /api/agents/rsforms/:id/description` accepts only `{expected_time_update, description}`. The description is a required string, may be empty, preserves whitespace, and is limited to 100000 characters. In one transaction it conditionally updates only description and a strictly advancing timestamp, rechecks edit permission and audits the action. It creates no version snapshot and uses ordinary write quotas. Title, alias, items, formulas, attribution and access policy are unchanged. A stale revision returns 409 without writing.

The MCP host reads before writing, sends exactly one CAS request, then independently reads back and compares description and normalized schema content. Success returns `{targetId, description, time_update}`. A timeout, lost response or readback mismatch is uncertain; inspect Portal before making another call. No failed write is automatically repeated. Existing prepared full replacements retain their old base timestamp and will conflict after a description edit.

Install both the backend route and MCP adapter 2.1.0 to enable this tool. Existing database tables and credential files need no migration. Restart the single HTTP host after installation and refresh the client's tool catalog. Installing only the MCP adapter against an older backend returns a sanitized route failure; it never falls back to full replacement. Deployment and service administration remain outside this package.
