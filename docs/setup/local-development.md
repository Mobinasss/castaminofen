# Local development

## Prerequisites

- Node.js 22.12+ (the workspace currently uses Node 22.16).
- pnpm 10.32.1 via Corepack or a pinned global installation.
- Docker Engine and Docker Compose plugin.

## Start services

```bash
cp .env.example .env
pnpm install
pnpm infra:up
pnpm --filter @castaminofen/api db:generate
pnpm db:deploy
pnpm admin:bootstrap
pnpm dev
```

The API and Next.js configuration load the monorepo-root `.env`. The API development runner compiles with the TypeScript compiler before starting NestJS, preserving decorator metadata for dependency injection; it stops the API if compilation fails. The API refuses to start unless `NODE_ENV`, `DATABASE_URL`, and a 32-byte `JWT_ACCESS_SECRET` are set. In production, it additionally requires independent `IP_HASH_SECRET` and exact HTTPS `WEB_ORIGIN` values. Development invitation tokens are only returned when `NODE_ENV=development` or `test`.

After the migrations are applied, provision the initial platform owner with `pnpm admin:bootstrap`. The command is repeatable; see `docs/setup/admin-user-fa.md` for account behavior and verification.

## Useful commands

```bash
pnpm infra:down
pnpm db:status
pnpm db:migrate
pnpm db:deploy
node scripts/verify-foundation.mjs
node scripts/verify-phase2.mjs
pnpm --filter @castaminofen/api test
```

`db:migrate` is for local schema development and may create a migration. `db:deploy` applies committed migrations and is the deployment command.

## Local endpoints

- Web: `http://localhost:3000/en` and `http://localhost:3000/fa`
- Login and registration: `/en/login`, `/fa/login`, `/en/register`, `/fa/register`
- API: `http://localhost:4000/api/v1`
- Swagger: `http://localhost:4000/api/docs`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6390` (host port mapped to container port `6379`)
- MinIO API: `localhost:9000`; console: `localhost:9001`

## Authentication smoke test

1. Open `/en/register` or `/fa/register` and create an account with a 12+ character password.
2. The browser receives a short-lived access JWT in memory and an opaque refresh token in an HttpOnly cookie.
3. Refresh is performed through the CSRF bootstrap + refresh endpoint. The web client coordinates same-tab refreshes and uses the Web Locks API where available to serialize cross-tab refreshes.
4. Open `/api/docs` to inspect the route contract. If you want to test cookie-authenticated register/login from Swagger UI, include the Swagger origin in the exact `WEB_ORIGIN` allowlist.

Email verification, password reset and production invitation email delivery are not wired until a transactional email provider is selected. In development, the invitation API returns a one-time development token; never enable that behavior in production.


## Phase 3 RSS catalog

After the Phase 3 migration is applied, start the worker in a separate terminal:

```bash
pnpm --filter @castaminofen/worker dev
```

On startup, the worker imports the 16 normalized unique sources from `apps/worker/src/data/rss-sources.json`, then schedules refreshes every six hours. The original uploaded list is preserved at `docs/data/rss-feeds.source.txt`. The worker requires network access to the feed publishers, PostgreSQL and Redis. It does not download or re-host publisher audio files.
