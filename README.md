# Castaminofen — Premium Audio Platform

**Brand:** Castaminofen (English) · کستامینوفن (Persian)  
**Product order:** Premium Audio Platform → Professional Creator Platform → Social Audio Ecosystem.

A bilingual (English/Persian), RTL/LTR-aware Web + PWA monorepo. The repository includes the application foundation, identity/session/RBAC, podcast catalog and RSS ingestion, listener experience, Creator Studio, community/social features and platform administration. Full audio transcoding, first-party audio hosting, transactional email delivery and production infrastructure still require separate implementation or deployment work.

## Stack

- Web: Next.js App Router, React, TypeScript, next-intl, Tailwind CSS, Zustand, React Hook Form and Zod.
- API: NestJS 12 REST, Prisma 7, PostgreSQL, Argon2id, JOSE/JWT, Swagger 12, throttling 6.8, validation and Pino structured request logging.
- Worker/infrastructure: BullMQ, Redis, MinIO/S3-compatible storage, Docker Compose.
- Workspace: pnpm + Turborepo.

## Requirements

- Node.js `>=22.12`
- pnpm `10.32.1`
- Docker Engine + Docker Compose plugin for local PostgreSQL, Redis and MinIO

## Setup

```bash
cp .env.example .env
# Keep the sample secrets for local development only; replace them before any shared deployment.
pnpm install
pnpm infra:up
pnpm --filter @castaminofen/api db:generate
pnpm db:deploy
pnpm admin:bootstrap
pnpm dev
```

Web: `http://localhost:3000/en` or `http://localhost:3000/fa`  
Login: `/en/login` or `/fa/login`  
Registration: `/en/register` or `/fa/register`  
API liveness: `http://localhost:4000/api/v1/health/live`  
API readiness: `http://localhost:4000/api/v1/health/ready`  
Swagger: `http://localhost:4000/api/docs`  
OpenAPI JSON: `http://localhost:4000/api/openapi.json`  
MinIO console: `http://localhost:9001`

The API and Next.js config load the root `.env`. The API development command compiles with `tsc` before starting NestJS so decorator metadata is emitted; compilation errors prevent the server from starting. The browser API base URL is `NEXT_PUBLIC_API_BASE_URL`; set it to the externally reachable API origin for non-local environments.

## Initial super-admin

Run `pnpm admin:bootstrap` after applying database migrations. It provisions the initial `Rmin` account (`rmin.alborzi@gmail.com`) with the global `SUPER_ADMIN` role. The bootstrap is repeatable and does not reset an existing active account password. See [the Persian admin setup guide](docs/setup/admin-user-fa.md). Change the initial password after the first sign-in.

## Database operations

```bash
pnpm db:generate
pnpm db:migrate     # local development; creates a new migration if schema changed
pnpm db:deploy      # apply committed migrations in a deployment
pnpm db:status
```

The Phase 2 identity/RBAC migration is `apps/api/prisma/migrations/20261210120000_identity_and_rbac/migration.sql`; Phase 3 audio-domain migration is `apps/api/prisma/migrations/20261210170000_core_audio_domain/migration.sql`. Built-in organization roles, permissions and initial catalog categories are seeded by their migrations.

## Authentication notes

- Access JWTs last 10 minutes and remain in browser memory only.
- Refresh tokens are opaque, stored hashed in PostgreSQL, and sent only in an HttpOnly cookie.
- Refresh rotation uses a token family and replay detection; the API checks active sessions on authenticated requests.
- Passwords use Argon2id. Organization authorization is scoped through memberships and normalized role permissions.
- Email verification, password reset and production invitation email delivery require a configured transactional email provider and are not represented as complete.

See `docs/security/authentication-and-authorization.md` and `docs/api/phase-2-authentication.md` before integrating clients.

## Phase 3 audio catalog and RSS import

- `apps/worker/src/data/rss-sources.json` contains the 16 unique RSS feeds extracted from the supplied `rss-feeds.txt`.
- The RSS worker imports podcast metadata and episode metadata on startup, then refreshes feeds every six hours. With the supplied Compose mapping, host-run API/worker processes connect to Redis at `localhost:6390` (inside Docker networks use `redis:6379`).
- Import is idempotent by canonical feed URL and `(podcastId, guid)`. ETag/Last-Modified support avoids unnecessary downloads.
- Audio enclosure files are not copied or re-hosted; the platform stores the source URL and metadata.
- Public catalog: `/api/v1/catalog/podcasts`, `/api/v1/catalog/categories`, `/api/v1/catalog/podcasts/:slug`, `/api/v1/catalog/episodes/:id`.
- Creator podcast and episode endpoints are organization-permission protected.

Apply the Phase 3 migration and start the worker:

```bash
pnpm db:generate
pnpm db:deploy
pnpm --filter @castaminofen/worker dev
```

See `docs/architecture/phase-3-audio-domain.md` for the complete domain model, RSS behavior, endpoint contract and acceptance limitations.

## Quality checks

```bash
node scripts/verify-foundation.mjs
node scripts/verify-phase2.mjs
node scripts/verify-phase3.mjs
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Static verification scripts do not replace dependency-aware typechecking, runtime tests or end-to-end testing. This project archive includes `pnpm-lock.yaml`; install with `pnpm install --frozen-lockfile` so dependency resolution matches the committed lockfile.

## Local infrastructure and secrets

`docker-compose.yml` provisions PostgreSQL 17, Redis 7 and MinIO with development-only credentials. Never reuse these credentials or the sample JWT/IP-hash secrets outside local development. Use a secret manager, TLS, backups and tested restore procedures in production.

## Brand source files

- `packages/ui/src/tokens.css` is based on the supplied `tokens.css` and retains its dark/light palette and semantic token names.
- `apps/web/public/brand/logo.png` and `mascot.png` are sourced from the supplied Castaminofen icon archive.
- PWA icons and the favicon are copied from the supplied brand assets.

## Product decisions and phase status

See `docs/release/phase-2-delivery-report.md`, `docs/architecture/phase-0-final.md`, `docs/architecture/phase-2-data-model.md`, `docs/security/authentication-and-authorization.md`, `docs/api/phase-2-authentication.md`, and `PROJECT_STATUS.md`.


## Phase 4 — Listener Experience

Listener discovery, personal library, subscriptions, favorites, listening progress, recommendations, and playlist APIs/pages are implemented in this workspace. See `docs/architecture/phase-4-listener-experience.md`, `docs/api/phase-4-listener-api.md`, and `docs/release/phase-4-delivery-report.md`. The uploaded user schema is preserved at `docs/data/schema.user-supplied.prisma`; the active Prisma schema extends it with Phase 4 relations and tables.

Run `pnpm phase4:verify` for static Phase 4 checks. Runtime acceptance still requires installed dependencies and PostgreSQL/Redis services.

## Phase 6 — Community and social

Phase 6 adds timestamped episode comments, focused episode discussion threads, listener follows, public/private profiles, profile photo uploads to S3-compatible storage, a followed-creator episode feed, in-app notifications, blocking, and report intake. See:

- `docs/architecture/phase-6-community-social.md`
- `docs/api/phase-6-community-social.md`
- `docs/release/phase-6-delivery-report.md`

After installing dependencies and starting the local infrastructure, apply the additive migration and regenerate Prisma Client:

```bash
pnpm db:generate
pnpm db:deploy
pnpm phase6:verify
```

The Phase 6 report lists the full build and runtime acceptance checklist. Report moderation UI remains part of Phase 7.

## Phase 7 — Platform administration and first administrator

The Persian step-by-step guide for creating the first `SUPER_ADMIN` is available at `docs/setup/admin-user-fa.md`. It starts with a normal user registration and grants the global role only through a controlled PostgreSQL transaction. Never add an administrator role through public registration.

## Phase 8 — Quality and production readiness

Run the Phase 8 static repository checks with:

```bash
pnpm phase8:verify
```

The release checklist, production configuration guidance and operational limitations are documented in `docs/architecture/phase-8-quality-production.md` and `docs/release/phase-8-delivery-report.md`. These checks do not replace runtime/staging acceptance.


## Phase 9 — Stability and premium role dashboards

Phase 9 adds the premium listener dashboard, creator profile management in Creator Studio, role-aware administrator console and protected administrator identity endpoint. It also adds elevated-account protection and responsive premium styling. Run the static Phase 9 checks with:

```bash
pnpm phase9:verify
```

The runtime acceptance checklist is in `docs/release/phase-9-acceptance-report.md`. Static checks are not a substitute for dependency-aware tests, browser acceptance, database validation or production deployment verification.


## Phase 16 — Security, infrastructure reliability and staging release

Phase 16 adds production TLS startup guards for PostgreSQL/Redis, additional sensitive-header log redaction, an S3-compatible bucket readiness probe, Staging smoke/load-test tooling and encrypted Production PostgreSQL backup support with a disposable restore-drill script. See:

- `docs/security/phase-16-security-audit-fa.md`
- `docs/architecture/phase-16-infrastructure-reliability-fa.md`
- `docs/operations/phase-16-release-runbook-fa.md`
- `docs/release/phase-16-delivery-report-fa.md`

Run static checks with `pnpm phase16:verify`. Staging smoke checks require `STAGING_API_BASE_URL`; load tests require k6. Production backups require `age` and `BACKUP_ENCRYPTION_RECIPIENT`. These tools do not constitute a deployed Staging environment or a completed external penetration test.
