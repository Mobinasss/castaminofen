# Local-First Architecture

## Runtime topology

- PostgreSQL is the system of record.
- Redis is an internal cache and BullMQ dependency.
- MinIO/S3-compatible object storage provides internal media storage.
- NestJS API and Next.js web use internal HTTP/DNS endpoints.
- Workers process RSS, discovery, notification, and media jobs internally.
- Public global internet access is optional for discovery and imported-provider refresh.

## Failure boundaries

Database and storage failures affect core availability and must use backups and monitored replicas.
Redis failures degrade cache/queue operation; core database operations must remain the source of truth.
External discovery failures must not block login, feeds, profiles, messaging, or existing media playback.

## Authentication

Authentication is local: Argon2id password hashing, local JWT sessions, refresh tokens, and PostgreSQL-backed users/roles. It has no OAuth dependency.
