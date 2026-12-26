# Phase 7 Admin API

Global roles: `SUPER_ADMIN`, `PLATFORM_ADMIN`, and `MODERATOR`. All endpoints are under `/api/v1/admin`, require `Authorization: Bearer <access-token>` and a current global role assignment. Roles are evaluated from PostgreSQL on each request.

| Route | Roles | Purpose |
|---|---|---|
| `GET /me` | all admin roles | Current active administrator identity and global role keys for role-aware UI navigation |
| `GET /overview` | SUPER_ADMIN, PLATFORM_ADMIN | Aggregate counts and recent users |
| `GET /users` | SUPER_ADMIN, PLATFORM_ADMIN | Paginated user search |
| `PATCH /users/:id/status` | SUPER_ADMIN, PLATFORM_ADMIN | Activate/suspend; suspension revokes sessions. Only SUPER_ADMIN may change the status of SUPER_ADMIN or PLATFORM_ADMIN accounts |
| `GET /podcasts` | all admin roles | Podcast review queue |
| `PATCH /podcasts/:id/status` | all admin roles | Draft/publish/archive |
| `PATCH /podcasts/:id/featured` | SUPER_ADMIN, PLATFORM_ADMIN | Toggle featured placement |
| `GET /episodes` | all admin roles | Episode review queue |
| `PATCH /episodes/:id/status` | all admin roles | Draft/publish/failed status |
| `GET /reports` | all admin roles | Moderation queue |
| `PATCH /reports/:id` | all admin roles | Review/resolve/dismiss report |
| `GET /audit-logs` | SUPER_ADMIN, PLATFORM_ADMIN | Recent administrative audit events |
| `GET /settings` | SUPER_ADMIN, PLATFORM_ADMIN | Read platform settings |
| `PATCH /settings` | SUPER_ADMIN | Upsert a JSON setting |

Mutations are audited. User suspension revokes active sessions. Report status updates persist the moderator and resolution metadata. Content moderation changes state but does not purge records.
