# Phase 8 — Quality and production readiness

## Purpose

Phase 8 establishes a repeatable release gate and operational runbook for the existing monorepo. It does not claim that a public production deployment has already been provisioned.

## Release gates

1. Install dependencies from a committed lockfile with `pnpm install --frozen-lockfile`.
2. Generate Prisma Client and validate the schema.
3. Apply only pending additive migrations using the deployment workflow; never use `migrate reset` against persistent data.
4. Run all phase verification scripts (foundation and phases 2–8).
5. Run formatting, lint, typecheck, unit tests and production build.
6. Run runtime smoke checks against a disposable/staging database and verify `/api/v1/health/live` and `/api/v1/health/ready`.
7. Verify authentication, role boundaries, admin moderation, upload storage, catalog and listener journeys in staging.
8. Confirm backups and perform a restore rehearsal before production traffic.

## Health endpoints

- `GET /api/v1/health/live` reports that the API process is alive.
- `GET /api/v1/health/ready` checks PostgreSQL, Redis and the configured S3-compatible bucket; readiness is returned only when all three dependencies are reachable.

The readiness endpoint checks PostgreSQL, Redis and the configured S3-compatible bucket. It does not prove that email delivery, RSS workers or every downstream integration is healthy.

## Production configuration

- Set `NODE_ENV=production`.
- Set a unique `JWT_ACCESS_SECRET` of at least 32 bytes; never use the development sample.
- Set a separate `IP_HASH_SECRET` of at least 32 bytes, different from the JWT secret.
- Set `WEB_ORIGIN` to exact HTTPS origins without paths.
- Set production `DATABASE_URL` with `sslmode=require` (or stricter), `REDIS_URL` with `rediss://`, and S3-compatible storage credentials and bucket configuration from a secret manager.
- Terminate TLS at a trusted ingress/reverse proxy. Restrict database, Redis and object-storage administration ports to private networks.
- Set secure cookie behavior at the deployment edge and verify refresh/CSRF flows over HTTPS.
- Configure transactional email before relying on verification, password reset or invitations; those flows are not complete merely because the UI exists.
- Configure centralized logs/alerts without logging passwords, tokens, cookies, authorization headers or raw sensitive request bodies.

## Data protection and operations

- Schedule encrypted PostgreSQL backups and object-storage backups/versioning according to retention requirements.
- Test restoring both relational metadata and uploaded objects; a database-only restore may leave avatar/media references unavailable.
- Monitor disk, database connections, queue/worker failures, 5xx rates and expired sessions.
- Apply migrations as a reviewed release step. Prefer additive changes and document forward-fix/rollback strategy; do not assume every schema migration is safely reversible.
- Keep development credentials and local Docker Compose exposed ports out of production.

## Admin bootstrap

Follow [`docs/setup/admin-user-fa.md`](../setup/admin-user-fa.md) to create a normal account and grant `SUPER_ADMIN` through a controlled PostgreSQL transaction. Do not seed an arbitrary administrator or expose role assignment through public registration.

## Known release limitations

- The current project archive includes `pnpm-lock.yaml`, and CI installs with `pnpm install --frozen-lockfile`. Keep the lockfile committed and regenerate it only through the pinned pnpm version when dependencies change.
- The current CI workflow runs static checks, lint, typecheck, tests and build, but a successful CI run is not yet demonstrated by this authoring step.
- Readiness checks PostgreSQL, Redis and object storage. Worker checks and end-to-end browser tests remain separate staging acceptance tasks.
- Production infrastructure, secret manager, TLS ingress, email provider, backup schedule and restore rehearsal must be configured by the deployment operator.
