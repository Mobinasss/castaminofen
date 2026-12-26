# Offline Deployment

## Required prepared bundles

1. pnpm dependency store and lockfiles
2. Node 22.12+ runtime
3. Docker/OCI images
4. PostgreSQL, Redis, and MinIO image archives
5. Prisma generated client and migrations
6. Next.js production build
7. Font and icon assets
8. Environment template
9. Database backup/restore bundle

## Docker

Production must avoid mutable tags. PostgreSQL and Redis are pinned in Compose. The MinIO `latest` tag remains a deployment risk and must be replaced with an operator-approved immutable version before production.

## Offline build rule

Do not claim offline build success unless a cold environment has no global network and all dependencies are available from an internal package registry or staged cache.
