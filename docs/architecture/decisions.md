# Architecture decisions — confirmed after Phase 0 review

| Decision | Confirmed direction | Engineering consequence |
|---|---|---|
| Platform | Web + PWA | Next.js responsive web app; installable manifest; conservative offline navigation fallback first. Offline audio/downloads remain later work and must respect browser storage limits and content rights. |
| Creator organization | Teams enabled from the start | Creator content belongs to an organization/workspace, not a single user. Membership, invitations, scoped roles and per-resource authorization are foundational domain concepts. |
| Monetization | Later | Do not implement checkout, billing or paid entitlements in Phase 1. Keep future billing isolated behind an entitlement boundary; no revenue or subscription UI may imply live payments. |
| Languages | English + Persian from launch | Locale routing `/en` and `/fa`; server-rendered `lang` and `dir`; RTL/LTR logical CSS; message catalogs for both languages. |
| Product hierarchy | Audio platform → Creator platform → Social audio ecosystem | Playback, discovery and listening data precede creator analytics and community breadth. |
| Architecture | Modular monolith | Next.js web, NestJS API and worker; PostgreSQL as source of truth; Redis for jobs/cache; S3-compatible media storage. |

## Creator-team domain model

- `CreatorOrganization` owns creator workspaces and is the durable owner of podcasts and episodes.
- `CreatorMembership` links users to organizations with status, invited/accepted timestamps and role assignment.
- `CreatorInvitation` stores a hashed, expiring, single-use invitation token and intended email; raw tokens are never persisted.
- `CreatorRole` and `CreatorPermission` represent workspace-scoped capabilities (e.g. owner, admin, editor, analyst). The API must enforce authorization at the service/use-case layer, not merely hide frontend controls.
- Organization ownership transfer is an explicit audited operation. A user leaving a team must not orphan content.
- A user may belong to multiple organizations. A creator profile is a public identity and is not the same thing as an organization membership.

## Deferred monetization boundary

Billing is deliberately excluded from the Phase 1 runtime. When introduced, billing customers/subscriptions/products/payment-provider references must be separate from core listening progress and creator membership. Access decisions consume an entitlement abstraction so the product can later support free, paid, promotional and team entitlements without embedding provider-specific logic in catalog or player modules.

## PWA boundary

The Phase 1 service worker only provides an offline navigation fallback. It must not cache authenticated API responses, private creator drafts, signed media URLs or audio files. Offline audio is a separate product/security decision and is not claimed as implemented.
