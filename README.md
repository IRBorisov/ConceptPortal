<div align="center">
  <a href="https://portal.acconcept.ru/" target="_blank">
    <img width="650" src="rsconcept/frontend/public/logo_full.svg" />
  </a>
</div>

<br />
<br />

[![Backend CI](https://github.com/IRBorisov/ConceptPortal/actions/workflows/backend.yml/badge.svg?branch=main)](https://github.com/IRBorisov/ConceptPortal/actions/workflows/backend.yml)
[![Domain CI](https://github.com/IRBorisov/ConceptPortal/actions/workflows/domain.yml/badge.svg?branch=main)](https://github.com/IRBorisov/ConceptPortal/actions/workflows/domain.yml)
[![Frontend CI](https://github.com/IRBorisov/ConceptPortal/actions/workflows/frontend.yml/badge.svg?branch=main)](https://github.com/IRBorisov/ConceptPortal/actions/workflows/frontend.yml)
[![RSTool CI](https://github.com/IRBorisov/ConceptPortal/actions/workflows/rstool.yml/badge.svg?branch=main)](https://github.com/IRBorisov/ConceptPortal/actions/workflows/rstool.yml)
[![Uptime Robot status](https://img.shields.io/uptimerobot/status/m797659312-8ab26c72de49d8d92eccc06e?label=Live%20Server)](https://portal.acconcept.ru)

**Concept Portal** is a web application for editing RSForm schemas. The UI is a Vite React app; the API is a Django service backed by PostgreSQL.

## Repository Layout

| Path                   | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `rsconcept/frontend`   | Portal UI. Uses the workspace `@rsconcept/domain` package. |
| `rsconcept/backend`    | Django API. Python dependencies are managed by `uv`. |
| `rsconcept/domain`     | Shared TypeScript domain package.                    |
| `rsconcept/rstool`     | Agent library, stdio, HTTP RPC and Portal REST client. |
| `rsconcept/rstool-mcp` | MCP adapter over `rstool`.                           |
| `scripts/dev`          | Local setup, sample data, and development helpers.   |
| `scripts/prod`         | Production update helpers.                           |
| `nginx`                | Local and production reverse proxy configuration.    |

The npm packages in `domain`, `rstool`, and `rstool-mcp` are independently publishable. Local development uses a **pnpm workspace** at the repo root so `@rsconcept/domain` and `@rsconcept/rstool` resolve to in-tree sources.

## Local Development

**Prerequisites:** Docker Desktop, Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js and [pnpm](https://pnpm.io/) as specified in [`package.json`](package.json), PowerShell, and VS Code or another IDE that can use [`.vscode/launch.json`](.vscode/launch.json).

1. Install dependencies (repo root, pnpm workspace):

   ```powershell
   pnpm install
   pnpm --filter @rsconcept/domain run build
   pnpm --filter @rsconcept/domain run build:model-types
   ```

   Or run `.\scripts\dev\LocalDevSetup.ps1` (also sets up the Python backend).

2. Start the local debug stack:

   ```bash
   docker compose -f docker-compose-dev.yml up --build -d
   ```

3. Load sample data when needed:

   ```powershell
   .\scripts\dev\PopulateDevData.ps1
   ```

Use [`.vscode/launch.json`](.vscode/launch.json) to start app configurations, run tests, and attach debuggers. GitHub Actions run linting and CI builds on push.

Without Docker (e.g. Cursor Cloud VMs): bare-metal ports, SQLite bootstrap, and related notes are in [`.agents/CURSOR-CLOUD.md`](.agents/CURSOR-CLOUD.md).
The Django model-details and relativization endpoints use the Node.js bundles from `build:model-types`. Rebuild them after changing the corresponding domain code.

To update dependencies across all `rsconcept` projects in one shot:

```powershell
.\scripts\dev\UpdateDependencies.ps1
```

## Local production-like build

Mirrors production layout on `localhost`, without production secrets.

1. Place a TLS certificate (self-signed is fine) at:
   - `nginx/cert/local-cert.pem`
   - `nginx/cert/local-key.pem`
2. Start:

   ```bash
   docker compose -f docker-compose-prod-local.yml up --build -d
   ```

## Grammar and npm Packages

RSLang grammar source lives in `rsconcept/domain`. After changing grammar files, regenerate the domain package output:

```bash
cd rsconcept/domain && pnpm run generate
```

After grammar or domain API changes, rebuild domain (`pnpm --filter @rsconcept/domain run build`) and test consumers. For npm releases, publish a new `@rsconcept/domain` version per [`PUBLISHING.md`](rsconcept/domain/PUBLISHING.md).

The npm packages are published manually from this repo:

| Package                 | Guide                                                 |
| ----------------------- | ----------------------------------------------------- |
| `@rsconcept/domain`     | [`PUBLISHING.md`](rsconcept/domain/PUBLISHING.md)     |
| `@rsconcept/rstool`     | [`PUBLISHING.md`](rsconcept/rstool/PUBLISHING.md)     |
| `@rsconcept/rstool-mcp` | [`PUBLISHING.md`](rsconcept/rstool-mcp/PUBLISHING.md) |

When dependencies change, release in order: **domain -> rstool -> rstool-mcp**.

External agents can install `@rsconcept/rstool` and follow [`skills/INSTALL.md`](rsconcept/rstool/skills/INSTALL.md). MCP-capable hosts can install `@rsconcept/rstool-mcp` globally and point the client at the `rstool-mcp` binary.

## Production deployment

Runs on the live server with real secrets and public hostnames.

**Secrets** (under `secrets/`):

- `db_password.txt`
- `django_key.txt`
- `email_host.txt`, `email_user.txt`, `email_password.txt`

**Configuration to review:**

- SSL/TLS and ports: `rsconcept/backend/.env.prod`
- Portal and API hostnames: `rsconcept/frontend/env/.env.production`, `nginx/production.conf`
- Privacy policy PDF: `rsconcept/frontend/public/privacy.pdf`

**TLS (Certbot):**

```bash
docker compose -f docker-compose-prod.yml run --rm certbot certonly \
  --webroot --webroot-path /var/www/certbot/ \
  -d portal.acconcept.ru -d api.portal.acconcept.ru
```

**Start:**

```bash
docker compose -f docker-compose-prod.yml up --build -d
```

**Upgrading OSS relativization to context functions**

This release targets new operations. Before upgrading from OSS migration 0017,
check for existing relativizations. If any exist, plan their conversion separately.
A refresh with the other release can replace a managed constituent and break
downstream references. Keep the application and its projection module on the same release.

Pause writes and verify a full database snapshot including `django_migrations`
before upgrading. The database dump in `CreateBackup.sh` omits that table.
Before rolling back, save a separate full snapshot of the upgraded database.
Reversing OSS migrations 0019 and 0018 drops unmatched manual texts and review
decisions. Reapplying the migrations creates empty fields. Restore the old release
with its matching pre-upgrade snapshot. To recover later edits, restore the
upgraded snapshot separately with the matching application, verify the affected
OSS previews and reconcile changes before reopening writes.

**Update:**

```bash
bash scripts/prod/UpdateProd.sh
```

## Contributing

We welcome issues, discussions, and direct feedback to the maintainer.

Before opening a pull request, run the relevant **Test** configurations from [`.vscode/launch.json`](.vscode/launch.json) and use a short commit type marker:

- 🚀 **F** — new feature
- 🔥 **B** — bug fix
- 🚑 **M** — small fix
- 🔧 **R** — refactor or code cleanup
- 📝 **D** — documentation only
- 💬 **I** — infrastructure changes
