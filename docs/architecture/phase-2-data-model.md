# Phase 2 — Identity and team data model

The Phase 2 migration creates the identity and access-control core. Product catalog, playback, subscriptions, community, and analytics entities remain assigned to later phases rather than being prematurely coupled to authentication.

```text
User 1──1 UserProfile
User 1──N AccountSession 1──N RefreshToken
User N──N Role through UserRole (global roles)
Role N──N Permission through RolePermission
User N──N CreatorOrganization through CreatorMembership ── Role (organization scope)
CreatorOrganization 1──N CreatorInvitation ── Role
User 1──N EmailVerificationToken
User 1──N PasswordResetToken
User 1──N AuditLog
CreatorOrganization 1──N AuditLog
```

## Important constraints

- Email is stored both as a display-preserving value and as a lowercase normalized unique value. All identity lookup and invitation matching use the normalized value.
- A profile is a one-to-one extension of the user. Public handle is optional and unique.
- Session family IDs group all rotations for a browser/device. Refresh token digests are unique; the raw token never enters the database.
- Membership has a unique `(organizationId, userId)` pair. A user may belong to multiple organizations.
- Organization slug, user email, normalized email, profile handle, refresh-token hash, invitation-token hash and permission key are unique.
- Organization deletion cascades membership/invitations. Owner deletion is restricted while owned organizations remain. User deletion cascades private sessions and tokens; audit actor references become null.
- Role and permission definitions are system records. Membership and role-permission joins cascade when a role/permission is removed; system roles are not exposed to user-controlled CRUD.
- `deletedAt` is used on users and organizations where restoration/audit may be required. Sessions and one-time tokens use explicit revocation/consumption/expiry timestamps instead of soft deletion.

## Indexing

Indexes cover user status and creation time, active sessions by user, session expiry, refresh family history, membership by user/organization and role, invitation lookup by organization/status/expiry and email/status, and audit history by actor/organization/target and time.

## Migration

`prisma/migrations/20261210120000_identity_and_rbac/migration.sql` is a reviewed SQL migration. Built-in role and permission data is seeded by the same versioned migration, making a fresh database reproducible. The migration also creates a PostgreSQL partial unique index that allows only one pending invitation per organization and normalized email; this index is intentionally SQL-managed because Prisma schema syntax does not model partial indexes. Do not edit an already-applied migration; add a new migration for future changes.
