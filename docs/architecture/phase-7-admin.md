# Phase 7 — Platform administration

## Scope

- A protected `/api/v1/admin` API and localized `/[locale]/admin` console.
- Global role authorization uses the existing `UserRole` / `Role` model. The API checks current database assignments on every request; it does not trust client-side role claims.
- `SUPER_ADMIN` and `PLATFORM_ADMIN` can view overview, manage accounts, feature content, inspect audit events and manage settings. `MODERATOR` can review reports and moderate podcasts/episodes.
- User suspension revokes all active account sessions in the same transaction. Administrators cannot suspend their own account.
- Podcast and episode status changes, featured selection, report decisions, account status changes and setting changes are recorded in `AuditLog`.
- Moderation reports support pending/reviewing/resolved/dismissed states and retain moderator, resolution note and review timestamp.
- Platform settings are stored as JSON values in `platform_settings`; only `SUPER_ADMIN` can write them.

## Initial role assignment

The migration creates `PLATFORM_ADMIN` and `MODERATOR` global roles. It intentionally does not guess which existing user should become an administrator. After migration, assign a trusted account explicitly in PostgreSQL:

```sql
-- Replace the email with the verified account chosen by the platform owner.
INSERT INTO "user_roles" ("userId", "roleId", "assignedBy")
SELECT u."id", r."id", u."id"
FROM "users" u CROSS JOIN "roles" r
WHERE u."emailNormalized" = lower('admin@example.com')
  AND r."key" = 'SUPER_ADMIN' AND r."scope" = 'GLOBAL'
ON CONFLICT ("userId", "roleId") DO NOTHING;
```

Grant `PLATFORM_ADMIN` or `MODERATOR` in the same manner after replacing the role key. Keep `SUPER_ADMIN` limited to platform owners. Never expose role assignment to public registration or ordinary user-facing endpoints.

## API routes

- `GET /admin/overview`
- `GET /admin/users?page=&q=`; `PATCH /admin/users/:id/status`
- `GET /admin/podcasts?page=&status=`; `PATCH /admin/podcasts/:id/status`; `PATCH /admin/podcasts/:id/featured`
- `GET /admin/episodes?page=&status=`; `PATCH /admin/episodes/:id/status`
- `GET /admin/reports?page=&status=`; `PATCH /admin/reports/:id`
- `GET /admin/audit-logs?page=`
- `GET /admin/settings`; `PATCH /admin/settings`

All routes require a valid active access-token session and a matching global role. The web route is not an authorization boundary; the API guard is authoritative.

## Operational notes

- Apply the additive migration with the existing deployment process; do not reset the database.
- Grant roles only to verified, trusted accounts using a controlled database operation.
- `platform_settings` is a generic JSON store, not a public runtime configuration API. Secret values must not be stored or returned through it.
- This phase provides moderation decisions and auditability. It does not automatically delete reported content, adjudicate report targets, implement appeals, or provide a legal/compliance retention workflow.
