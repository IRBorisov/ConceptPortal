# Agent API authentication

## Description-only editing

`POST /api/agents/rsforms/:id/description` accepts only `expected_time_update`
and `description`, preserving whitespace and allowing empty text up to 100000
characters. It uses existing edit permissions, ordinary write quotas and audit.
A conditional update changes only description and a strictly advancing revision;
permission recheck or stale base rolls back. It does not create a version or
replace constituents. The MCP host independently reads back the result.

## Approved MCP publication

`GET /api/agents/me` resolves active credentials to account ID, username, scopes and expiry without returning credential material. Publication requires `write` and owner or staff edit rights. Its transaction locks the item, checks the approved revision and supplied metadata, creates a snapshot and commits the replacement and optional receipt together. A stale base returns `409`. RSForm mutation helpers take a library-row write lock before editing constituents. [Payloads and receipts](../../../rstool/docs/PORTAL-PUBLISH.md) · [Hosted MCP credentials and OAuth](../../../rstool-mcp/PORTAL.md)

API keys contain a public prefix and a secret generated with
`secrets.token_urlsafe(32)`, giving the secret 256 random bits. Store the full
token as a SHA-256 hex digest. Authentication loads active candidates by their
public prefix and verifies the full digest with `hmac.compare_digest`.
Prefixes can contain underscores and can collide; neither grants access.

Password stretching protects human-chosen passwords with a small input space.
It adds avoidable CPU work to every Bearer request here, including invalid
secrets and valid requests that exceed a quota. SHA-256 preserves the existing
stored keys and is appropriate for these randomly generated secrets. This
helper must not be reused for human-chosen passwords.

CodeQL alert #18, `py/weak-sensitive-data-hashing`, treats the API token as data
requiring password stretching. The annotation on the SHA-256 operation scopes
the false-positive rationale to this operation and query. Other hashing and
password findings remain in scope. See the
[CodeQL query guidance](https://codeql.github.com/codeql-query-help/python/py-weak-sensitive-data-hashing/).

Read and write quotas use database counters shared by all workers. The local
cache only remembers recent refusals; losing it does not reset the quota.
Writes have a limit of 300 requests per minute and 5,000 per hour per user.
Heavy operations, including publication, creation, and version snapshots, also
use a shared hourly limit of 50 requests per user regardless of key scopes.
There is no process-local failed-authentication budget that could lock out
valid users behind the same NAT.

## Deployment compatibility

This change retains the SHA-256 storage format and the 64-character field.
The scope/expiry migrations preserve existing tokens, hashes, and expiry dates.
Deploy the `write` policy and migration `0005` before the updated frontend and
MCP adapter. The migration removes the old `publish` permission and preserves
each key's existing `read` and `write` permissions. A key with only the former
`publish` permission is left with an empty scope list. Rolling back to code that
requires `publish` again requires reissuing publishing keys with that scope.

Apply migrations `0006` (mutation receipts) and `0007` (MCP grants) before enabling prepared publication and OAuth in the MCP adapter. [Portal rollout](../../../rstool-mcp/PORTAL.md#access-and-current-publishing-tools)

Apply migration `0008` before advertising Client ID Metadata Documents. Enable discovery with `cimd.projects` in the OAuth configuration. Discovered public clients follow that project policy, and explicitly registered clients keep their own policies. Portal checks current policy and account status for every issued token. Removing the CIMD policy ends access for existing discovered-client grants. [OAuth configuration](../../../rstool-mcp/PORTAL.md#oauth)

Set `dynamic_registration.projects` to issue public client registrations directly from Portal using RFC 7591. This path disables CIMD discovery and requires no new database migration. Configure an exact audience and credential per MCP resource. Existing RSTool setups can keep `mcp_origin` and their current introspection secret. Direct Agent API keys retain their own lifetime, scopes and revocation. [Direct registration configuration](../../../rstool-mcp/PORTAL.md#direct-client-registration)

Before rolling back to a backend without key policies, revoke every scoped or expiring key, including already expired keys. The earlier backend ignores scopes and expiry and would otherwise give those keys the owner's full permissions again. Identify and revoke them while the policy fields still exist; do not reverse the migration first. Reissue replacement credentials only after deciding the rollback access policy. Database compatibility alone does not preserve key restrictions.

If the earlier password-hasher version of PR #99 was deployed, its migration
may already have revoked SHA-256 keys. Removing the migration does not undo
those revocations. PBKDF2-only keys cannot be converted without their plaintext;
those installations must reissue affected keys and update integrations.

## Key policy

The profile can create read-only or read/write keys and select a finite lifetime.
`write` grants access to mutations, including publication, subject to each
operation's object permissions. Scopes and `expires_at` are returned as nonsecret
metadata. The raw key is shown once. New keys require known, nonempty scopes and
a future expiration if an expiration is supplied. Expired keys do not consume
the active-key quota. Expired or revoked presented keys return 401. Requests
without a key can read public library data and have a per-address read limit.
The identity and key-management endpoints require authentication.

## Library cards and locked items

`PATCH /api/agents/library/:id` accepts a write credential, the exact
`expected_time_update` and a nonempty subset of `alias`, `title`, `description`,
`owner` (active user ID), `visible` and `read_only`. Check `GET /api/agents/library/:id/access`
for the flags and separate `can_write` (text) and `can_manage` (owner and flags).
A locked item rejects text changes even for staff. Unlock separately.
All checks use the original item. A stale revision returns 409 without changes.
An OSS propagates ownership and lock changes to its own schemas in the same folder.
Visibility affects only the target's catalog listing. See the
[client guide](../../../rstool/docs/PORTAL-PUBLISH.md#карточка-элемента-библиотеки).

## Moving an item

`PATCH /api/agents/library/:id/set-location` accepts `location` for a schema, OSS or model.
Send both `expected_location` and `expected_time_update` from the access response.
Each supplied condition is checked under lock. A mismatch returns 409 before any move.
Older clients can omit both. Moves preserve the content revision and access policy.

The owner or staff with write scope can move a locked item. Only staff may move items
into `/L`. An OSS move also locks its result schemas in ID order and moves those still
in the original folder with the same owner. Deploy the backend before the MCP adapter.
