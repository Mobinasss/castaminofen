# Phase 9 — Stability, premium experience and role dashboards

## Scope

Phase 9 is a stabilization and product-experience phase, not a claim that the platform is production-certified. It carries forward the existing NestJS API, Next.js web app, PostgreSQL/Prisma data model, Redis/BullMQ worker, MinIO object storage, RBAC and bilingual Persian/English routing.

## Product surfaces

### Listener dashboard

- Authenticated dashboard data continues to come from `/listener/dashboard`.
- Presents recorded listening time, playback checkpoint count, saved episodes and podcast subscriptions.
- Adds a responsive personal-space hero, continue-listening list, saved episodes, subscriptions, playlists, recommendations, social feed, notifications, profile editing and privacy controls.
- Loading, empty, retry and request-error states are explicit.
- Listening metrics are labelled as persisted playback events/checkpoints. They are not represented as unique listening sessions or downloads.

### Creator workspace

- Retains organization-scoped creator APIs and permission checks.
- Preserves podcast and episode management and existing analytics semantics.
- Adds the signed-in creator's profile editor to the studio so the creator's public identity can be maintained from the workspace.
- Does not claim direct media upload, transcoding, scheduled publishing or revenue analytics; these remain future work.

### Platform administration

- Adds `GET /api/v1/admin/me`, protected by the same database-backed global-role guard as the administration module.
- The response exposes only the current active account's ID, email, display profile and global role keys.
- The admin UI uses this endpoint before rendering administrative navigation. Accounts without a global admin role receive an explicit access-denied state.
- Navigation is role-aware: `SUPER_ADMIN` and `PLATFORM_ADMIN` see platform overview, user management and audit; `MODERATOR` receives moderation-focused navigation. Server-side authorization remains authoritative.
- Adds an administrator profile section. Profile edits still use the authenticated user-scoped profile endpoint.

## Design system and accessibility

- Adds premium dark-surface dashboard treatments using the existing Castaminofen token palette, accent colors and typography.
- Uses responsive grids, clear information hierarchy, restrained gradients, borders, hover states, and mobile layouts.
- Adds visible focus treatments to key form fields and respects `prefers-reduced-motion` for new loading animations.
- Persian/RTL direction remains set at the locale document and dashboard root.
- Existing logo, brand tokens, translations and shared UI package remain the source of brand identity.

## Security boundaries

- The browser never decides whether a user is an administrator. The API role guard checks live database assignments for each protected request.
- Production Super Admin bootstrap requires `SUPER_ADMIN_PASSWORD` from a secret manager; the local development fallback hash is not a production credential strategy.
- `GET /admin/me` is protected by `AccessTokenGuard` and `AdminRolesGuard` through the controller-level guards and role metadata.
- Role-based navigation is a usability aid only; it is not an authorization mechanism.
- A Platform Admin cannot suspend or reactivate a Super Admin or another Platform Admin. This higher-privilege account-status operation is reserved for a Super Admin.
- Profile editing uses `/users/me/profile`, which is scoped to the authenticated user.

## Known limitations and deferred scope

- This phase does not implement password change UI, MFA, email verification delivery, organization team-management UI, direct media upload/transcoding, global persistent playback, scheduled publishing, billing, or production analytics.
- Existing analytics remain based on stored listening checkpoints; unique listener/session semantics require a dedicated event/session model.
- Existing admin list screens are bounded by API page defaults; a complete paginated/filterable data-grid experience remains a follow-up.
- No live production deployment, browser E2E, load test, penetration test or external security audit is claimed by this delivery.

## Required acceptance commands

Run from the repository root in an environment with Node 22.12+, pnpm 10+, Docker and the required services:

```powershell
corepack pnpm install --frozen-lockfile
pnpm infra:up
pnpm db:generate
pnpm db:deploy
pnpm admin:bootstrap
pnpm foundation:verify
pnpm phase2:verify
pnpm phase3:verify
pnpm phase4:verify
pnpm phase5:verify
pnpm phase6:verify
pnpm phase7:verify
pnpm phase8:verify
pnpm phase9:verify
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Then perform the manual acceptance checklist in `docs/release/phase-9-acceptance-report.md` against a real local database and browser.
