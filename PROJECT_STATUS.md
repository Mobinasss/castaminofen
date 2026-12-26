# Castaminofen project status

**Product:** Castaminofen / کستامینوفن  
**Current phase:** Audio architecture audit and playback-engine hardening (Phase 1/2 implementation authored; dependency-aware build and runtime acceptance pending)  
**Workspace:** pnpm + Turborepo monorepo rooted at `audio-platform/` in the delivery archive.

## Confirmed product decisions

- Web + PWA.
- Creator organizations and multi-user teams from the beginning.
- Monetization deferred; no checkout, billing provider or paid entitlement enforcement is implemented.
- English and Persian from the beginning, with LTR/RTL routing.
- Product order: Premium Audio Platform → Professional Creator Platform → Social Audio Ecosystem.
- Official brand: Castaminofen (English), کستامینوفن (Persian).
- Official supplied `tokens.css` palette and supplied Castaminofen logos/icons are integrated.

## Phase 1 carry-forward

- pnpm/Turborepo workspace with Next.js web, NestJS API, BullMQ worker and shared UI package.
- English/Persian locale routing and PWA manifest/offline navigation fallback.
- Docker Compose definitions for PostgreSQL, Redis and MinIO.
- Phase 1 static foundation checks exist. Dependency installation, production build and live infrastructure checks were not verified in the prior phase.

## Phase 2 implementation authored

### Identity and data model

- Reviewed Prisma schema for users, profiles, sessions, refresh tokens, global roles, permissions, role-permission joins, organization memberships, invitations, email verification tokens, password-reset tokens and audit logs.
- PostgreSQL SQL migration creates the schema, constraints, indexes, foreign keys, enums and built-in organization roles/permissions.
- Organization membership is unique per `(organizationId, userId)`; users can belong to multiple workspaces.
- Workspace owner is represented as an OWNER membership. Ownership cannot be removed or changed through ordinary member-role endpoints.

### Authentication and account management

- Register and login endpoints with normalized email and Argon2id password hashing.
- Ten-minute HS256 access JWT with issuer/audience constraints.
- Thirty-day refresh sessions with opaque 48-byte refresh tokens; only SHA-256 token hashes are persisted.
- Refresh-token rotation is transactional, with family reuse detection and revocation.
- HttpOnly refresh cookie, SameSite=Lax, double-submit CSRF for refresh/logout, exact Origin allowlist for cookie-issuing operations, credentialed CORS and Helmet.
- Active database session check on every authenticated API request, enabling immediate session revocation.
- Logout, change password, list/revoke sessions, current-user endpoint and profile update.
- DTO validation, whitelist/forbid-unknown-fields global ValidationPipe, Swagger/OpenAPI, consistent response/error envelopes with request IDs, Pino redacted request logging and request throttling.

### Creator teams and RBAC

- Organization create/list/read/update.
- Member listing, invitations, invitation acceptance/revocation, member role changes and removal.
- Permission guard resolves normalized database role permissions within the requested organization.
- Built-in roles: OWNER, ADMIN, EDITOR and ANALYST.
- OWNER-only administrator assignment/removal rules; owner cannot be removed via member-management routes.
- Invitation tokens are hashed at rest, email-bound, single-use and expire after seven days.

### Brand and web integration

- Product package namespace and UI imports renamed to `@castaminofen/*`.
- Supplied brand tokens copied into shared UI tokens and semantic compatibility aliases added.
- Supplied logo, mascot, favicon, Android/PWA and Apple touch icons installed.
- PWA manifest updated to Castaminofen identity.
- Login and registration routes for both locales.
- Web auth client uses in-memory Zustand access-token storage; refresh token remains in HttpOnly cookie.
- Automatic session restoration calls CSRF bootstrap, refresh and `/auth/me`.

### Tests and documentation authored

- Vitest unit tests for cryptographic helpers, JWT claims/expiry, login behavior, organization permission checks and the web in-memory auth store. Nest companion packages were aligned to the Nest 12 line (`@nestjs/swagger` 12.1.3 and `@nestjs/throttler` 6.8.0).
- Security model, API contract and Phase 2 data-model documentation.
- Root README and `.env.example` updated for Castaminofen.

## Phase 3 implementation authored

- Core audio domain: Podcast, Episode, PodcastFeed, FeedSyncRun, Category, Tag and podcast-category/tag relations.
- PostgreSQL migration `20261210170000_core_audio_domain` with initial Persian category records and relational constraints/indexes.
- Public catalog read API with search, language/category filters, pagination, podcast detail and episode detail.
- Organization-scoped creator endpoints for creating and updating podcasts and creating episodes, guarded by existing `podcast.create` / `podcast.update` permissions.
- RSS 2.0 / Atom importer in the BullMQ worker; 16 canonical sources derived from 17 URL lines in the uploaded `rss-feeds.txt`.
- Idempotent episode upsert by `(podcastId, guid)`, ETag/Last-Modified conditional requests, retry/backoff, source advisory locks, six-hour recurring sync, bounded fetch size/time and per-feed sync history.
- Failed sources are stored as private draft placeholders; only successful parsed feeds are published.
- Audio enclosure URLs remain external; audio is not downloaded or re-hosted.
- `docker-compose.yml`, `.env.example` and CI pnpm version aligned with the supplied `docker.zip`.

## Explicitly incomplete / production blockers

1. Package registry access failed with DNS `EAI_AGAIN`; dependencies could not be installed and no lockfile was generated.
2. Docker CLI is unavailable; PostgreSQL, Redis and MinIO could not be started or health-checked.
3. Prisma Client generation, migration execution, database schema validation, TypeScript typecheck, lint, Vitest, web/API builds and browser E2E were not run.
4. Email verification, password reset and transactional invitation delivery are not implemented. The schema includes token tables, but no email delivery provider is configured. Registration reports `emailVerificationRequired: true`; production creator-organization creation and invitation acceptance fail closed for unverified accounts until verification is implemented.
5. The invitation API returns a development-only raw token when `NODE_ENV` is not production. In production it reports `delivery: not_configured`; it does not pretend an email was sent.
6. Throttling currently uses the Nest in-memory store. A shared Redis-backed store and account-aware abuse controls are required before multi-instance production.
7. Global admin workflows, account deletion/export, ownership transfer, security notifications and retention automation remain later work.
8. The RSS import batch is configured but has not been executed in this authoring environment: live RSS endpoints were inaccessible and PostgreSQL/Redis are not running. Do not interpret the registry as proof that feed records are already present in a live database.
9. Audio playback UI, uploads, transcoding, local media hosting and playback analytics remain subsequent implementation work.

## Commands attempted / verification

- Node: `v22.16.0` available.
- npm: `10.9.2` available.
- Corepack/pnpm download: blocked by DNS resolution of `registry.npmjs.org` (`EAI_AGAIN`).
- Docker: CLI unavailable.
- Actual final static results: foundation checks 13/13 passed; Phase 2 checks 31/31 passed; TypeScript/TSX syntax transpilation 61 files with 0 syntax diagnostics; JavaScript syntax checks passed; project JSON files parsed; Docker Compose YAML parsed. These are syntax/structure checks, not a dependency-aware typecheck or runtime test. See `docs/release/phase-2-delivery-report.md` for the acceptance matrix.

No dependency-aware test, migration, runtime or production-build success is claimed until it is executed in an environment with the required dependencies and services.

## Delivery report

See `docs/release/phase-2-delivery-report.md` for Phase 2 checks and `docs/architecture/phase-3-audio-domain.md` for the Phase 3 content domain and RSS import.


## Phase 4 implementation authored

- The user-supplied `/mnt/data/schema.prisma` is the source of truth for the phase 4 project schema. Identity, organization, Podcast, Episode, RSS, category and tag definitions are preserved, then extended with listener relations and models.
- Added `PodcastSubscription`, `EpisodeFavorite`, `ListeningProgress`, `ListeningHistory`, `Playlist`, `PlaylistItem`, `RecentlyViewedPodcast`, and `UserCategoryInterest`.
- Added migration `20261210183000_listener_experience` with foreign keys, unique constraints and indexes. The original Phase 3 migration is kept immutable. The new migration reconciles historical enum differences and fails safely if retired enum labels are in active data.
- Public discovery: category filters, search, featured podcasts, latest episodes, 30-day listening-based trending, podcast/episode/creator detail, and public playlist discovery/detail.
- Listener APIs: dashboard, library, subscriptions, favorites, progress/resume, rule-based recommendations, playlist CRUD, item add/remove, and complete-order reordering. All personal operations are scoped to the authenticated user.
- Web routes: explore, listener dashboard, library, podcast, episode, creator, public playlist, and private playlist management.
- Native audio playback uses original RSS enclosure URLs; progress is checkpointed and resume position restored for authenticated listeners. It does not claim persistent global player functionality.
- Unit tests authored for listener ownership and playlist reorder validation. See `docs/release/phase-4-delivery-report.md`.

## Phase 4 limitations and next steps

- Runtime database validation, Prisma Client generation, API/web builds, Vitest, typecheck, lint, and browser E2E remain unverified because dependencies and Docker services are unavailable in the authoring environment.
- The global persistent player, queue, media processing, self-hosted audio, offline downloads, creator studio, community and admin remain subsequent scope.
- Listening-history rows represent playback checkpoints/events, not deduplicated unique sessions.
- If a deployed database has Phase 3 enum values `SCHEDULED`, `ARCHIVED`, or `PARTIAL` in use, Phase 4 migration intentionally stops for explicit data remediation.

## Historical phase transition

Phase 5 — Creator Studio followed Phase 4. Phase 5 build and compiled-API startup were confirmed by the user in the local Windows environment; complete browser end-to-end and production acceptance remain separate checks.

## Phase 5 implementation authored — Creator Studio (partial delivery)

- Added bilingual `/[locale]/studio` with organization discovery/selection and creator-workspace creation.
- Added organization-scoped Creator Studio API for overview analytics, podcasts, episodes, episode update/publish/unpublish and deletion. All routes enforce access-token authentication plus organization membership and permission checks on the server.
- Added organization-scoped content inventory and analytics using actual `ListeningHistory` records from the previous 30 days. UI labels these as persisted playback checkpoints/events, not audited unique sessions, downloads, or revenue.
- Added podcast/episode draft creation and immediate publish/unpublish actions; an episode cannot be published without an audio URL. Published episode counters are updated transactionally.
- Fixed the reported `PermissionsGuard` TypeScript patterns by narrowing Express route params (`string | string[]`) and resolving membership, active organization, role permissions and permission keys through explicit Prisma queries rather than stale nested relation types.
- Fixed the home catalog so that when no podcasts are editorially featured it displays the latest public catalog podcasts. Server-side catalog fetches prefer `API_BASE_URL`, and catalog failures now emit server logs instead of disappearing silently. Public catalog revalidation is 15 seconds.
- Added catalog troubleshooting, Creator Studio architecture/API docs, delivery report, service tests and `pnpm phase5:verify` static verification.

### Phase 5 still incomplete

- Direct MinIO binary uploads, media metadata extraction, transcoding and self-hosted media delivery.
- Scheduled publication/calendar and automated publishing.
- Full creator profile editing, organization/team settings, richer podcast/episode metadata editors and content-library workflows.
- Verified unique-session, download, revenue and monetization analytics.

### Phase 5 verification status

- Static project checks: foundation 13/13, Phase 2 31/31, Phase 3 12/12, Phase 4 12/12, Phase 5 16/16.
- TypeScript/TSX transpile syntax check: 77 files, 0 syntax diagnostics.
- Dependency-aware API/web TypeScript checks, Prisma Client generation/validation, Vitest, ESLint, production builds, database migration/runtime checks and browser E2E were not run: this environment has no pnpm executable, installed dependencies, Docker CLI, or running PostgreSQL/Redis services.


## Phase 6 implementation authored — Community and social

Implemented in this delivery:
- Additive Prisma models and migration for follows, blocks, timestamped comments, comment likes, episode discussions, bounded discussion replies, notifications, moderation reports, and avatar upload sessions.
- Profile privacy settings (public/private and activity visibility), public profile page, follow/unfollow, follower/following lists, block/unblock, and dashboard privacy controls.
- Timestamped comments and discussion topics on episode pages, with one-level replies and player seeking through timestamp controls.
- Audio-source URL/revision snapshots on comments and discussions. The API exposes `anchorCurrent`; the client disables stale seek anchors when the episode source changes.
- S3-compatible avatar POST policy flow with 5 MiB size cap, JPEG/PNG/WebP allowlist, short-lived upload grant, HEAD verification, private object storage, signed GET redirect, and removal.
- Social dashboard feed for new public episodes by followed creators, persisted notifications, new-episode notification creation during creator publishing, and report intake.
- Unit tests for self-follow, timestamp bounds, discussion range validation, and reply-depth constraints.

### Phase 6 verification boundary

- Prisma schema, SQL migration, API, and web code have been authored and statically inspected. `node scripts/verify-phase6.mjs` passes 17/17 checks; earlier phase verification scripts also pass.
- Global TypeScript parser checks found no new syntax diagnostics; dependency-aware type-check/build still requires the project dependencies and generated Prisma Client.
- Full build/test and Prisma generate/validate have **not** been executed in this workspace because dependencies are not installed here. The user must run the commands in the Phase 6 delivery report.
- A live PostgreSQL/MinIO upload test and browser E2E test have not been run. Local MinIO CORS is configured for localhost web origins; production CORS must be restricted to the deployed origin.
- Reports are persisted in `PENDING`; moderator review console and enforcement workflows remain Phase 7 work. Private-profile follow requests/approval are not included; private accounts cannot be followed in this phase.
- The social feed currently contains published episodes from followed creator accounts, not a general chronological stream of every comment/reply.


## Phase 7 implementation authored — Platform administration

- Added global-role protected admin API using database-backed `SUPER_ADMIN`, `PLATFORM_ADMIN`, and `MODERATOR` assignments; no client-side role claim is trusted.
- Added admin overview metrics, user search and activate/suspend actions, podcast and episode moderation endpoints, featured podcast management, moderation report workflow, admin audit log view, and a JSON platform-settings store.
- Suspending an account revokes its active sessions transactionally; self-suspension is blocked. Admin mutations write audit events.
- Added localized Persian/English admin console at `/[locale]/admin`, API/architecture documentation, additive migration, and `phase7:verify` static checks.
- Migration creates PLATFORM_ADMIN and MODERATOR roles but intentionally does not assign them to an account. A trusted verified account must be granted the appropriate global role explicitly as documented in `docs/architecture/phase-7-admin.md`.

### Phase 7 verification boundary

- Implementation and static verification script are authored. Dependency-aware Prisma generation/validation, TypeScript typecheck, API/web build, unit/integration tests, migration execution and browser E2E still need to be run in the user's configured environment.
- The admin UI and API are not considered production-accepted until these checks pass and role assignment is completed securely.


## Phase 9 implementation authored — Stability and premium role dashboards

- Reworked the listener dashboard into a premium responsive personal listening space with API-backed listening metrics, continue listening, saved episodes, subscriptions, playlists, recommendations, social feed, notifications, profile editing and privacy controls.
- Added explicit loading, empty and retry/error states for the listener dashboard.
- Added creator profile editing within Creator Studio while preserving organization-scoped content workflows and honest analytics/media-pipeline limitations.
- Added protected `GET /api/v1/admin/me` so the admin console can verify the active account's database-backed global roles before rendering its navigation.
- Added role-aware admin navigation and an explicit access-denied state for accounts without global administrator roles. Moderators are directed to moderation-focused sections; platform overview, user management and audit remain restricted to Super Admin and Platform Admin.
- Added an administrator profile section and refined premium dashboard/admin/profile visual treatments with responsive layouts, visible focus styles and reduced-motion handling.
- Hardened account-status administration: Platform Admin cannot suspend or reactivate a Super Admin or another Platform Admin; those operations require Super Admin. Production bootstrap requires the initial password through a secret manager.
- Added admin identity and elevated-account protection unit tests, `pnpm phase9:verify`, architecture/acceptance documentation and CI static verification.

### Phase 9 verification boundary

- Dependency-free static verification: foundation 13/13, Phase 2 31/31, Phase 3 13/13, Phase 4 12/12, Phase 5 16/16, Phase 6 17/17, Phase 7 11/11, Phase 8 18/18 and Phase 9 12/12.
- TypeScript/TSX syntax transpilation for all changed TypeScript files: 0 syntax diagnostics.
- Workspace typecheck, ESLint, Vitest execution, Prisma validation/generation, migrations, API runtime, browser E2E and production build are still pending because pnpm, installed dependencies and Docker services are unavailable in the authoring environment.
- See `docs/architecture/phase-9-stability-and-experience.md` and `docs/release/phase-9-acceptance-report.md` for scope and required runtime acceptance.

## Phase 10 implementation authored — Audio-first social network

- Added additive Prisma models for social posts, post likes, reposts, and post comments/replies; added a PostgreSQL migration without resetting or replacing existing tables.
- Added `PUBLIC` and `FOLLOWERS` post visibility. The post feed is personalized around the current user and followed accounts, excludes mutually blocked accounts, respects activity/privacy settings, and uses a stable compound cursor (`createdAt` + `id`).
- Added post create/read/edit/soft-delete API, like/unlike, repost/unrepost, comment/reply, public profile activity, and post reporting. Existing episode comments/discussions and `/social/feed` episode stream remain separate and backward-compatible.
- Added public episode search for composer attachment and a dedicated bilingual `/[locale]/community` page with post composer, attached episode selection, likes, comments, one-level replies, repost, report, own-post delete, and load-more behavior.
- Added latest episodes from followed creators to the community experience, profile social activity, social notification labels, desktop/mobile navigation, and timestamp deep links into the persistent audio player.
- Added Phase 10 architecture/API/delivery documentation, focused service tests, and `pnpm phase10:verify`.

### Phase 10 verification boundary

- `node scripts/verify-phase10.mjs` passes 14/14 static checks.
- Foundation, Phase 2, Phase 3, Phase 6, Phase 7, Phase 8 and Phase 9 static checks pass. Phase 4 and Phase 5 verifier assertions were corrected to match the actual implementation (resume is handled in the player store; home fallback uses the current 12-item catalog request).
- Dependency-aware TypeScript checks, ESLint, Vitest execution, Prisma schema validation/client generation, migration execution, API/web builds, and browser/mobile E2E have not been run because dependencies and PostgreSQL/Redis services are not installed/available in this authoring environment.
- The current community screen displays followed creators' newest episodes in a dedicated strip rather than merging episodes and posts into one globally interleaved timeline. This and audio-clip upload, post bookmarks, quote-reposts, comment edit/delete UI, moderator tooling, and production rate-limit tuning remain explicit follow-up work.

## Build log remediation — 2026-12-15

- Reviewed the supplied `pnpm build` log and corrected the reported `exactOptionalPropertyTypes` incompatibilities in the web catalog/player boundaries and affected page/component props.
- Added `@types/react@19.2.2` as a development dependency of `packages/ui` and synchronized the workspace importer in `pnpm-lock.yaml` so the shared UI source can resolve React declarations in its own workspace.
- Declared the UI build task as output-free in `turbo.json`, because that package is consumed as source by Next.js and does not emit a standalone build directory.
- All ten repository static verification scripts passed (157/157 checks).
- A dependency-aware post-fix build/typecheck/lint/test could not be run in this environment because pnpm could not be downloaded through Corepack: registry DNS returned `EAI_AGAIN`. Do not treat the post-fix production build as verified until the commands in `PATCH-NOTES-FA-BUILD-FIX.md` are run in a fully installed environment.


## Audio architecture audit and playback engine — Phase 1/2 implementation authored

- Audited the persistent `GlobalPlayer` mount, singleton `HTMLAudioElement`, Zustand `PlayerStore`, Track shape, Episode/Podcast pages, public catalog API, authenticated listener progress API, and Prisma listening models.
- Identified and addressed Track-switch races, shared per-track progress checkpoint state, seek jumps incorrectly counted as listened time, stale progress-restore responses, stale media events, and completed-episode resume behavior.
- Changed queue retrieval to run in the background so it does not block initial playback.
- Added source-aware media error mapping and keyboard controls for the Episode page progress slider.
- Added `player-progress.ts` helpers and focused unit tests; added `pnpm audio:verify` and included the static audio checks in CI.
- Static verification: Foundation through Phase 10 = 157/157; audio architecture/engine = 16/16; TypeScript/TSX syntax transpilation = 183/183; progress helper manual cases = 5/5.
- No database schema, migration, API route, or existing product module was removed.
- `pnpm`, workspace dependencies, and live services are not available in the authoring environment. Dependency-aware typecheck, Vitest, lint, Prisma validation, production build, and browser/runtime playback acceptance remain pending.
- Detailed findings, changed files, known risks, and acceptance steps: `docs/architecture/audio-architecture-audit-and-engine-phase-1-2-fa.md`.


## Phases 3–5 — Professional listening, listener account and podcast discovery (implementation authored)

- Extended the global player with queue insertion (play next / add to queue), queue item reordering/removal, clear-queue while retaining the current track, and sleep-at-end-of-current-episode.
- Added authenticated progress refresh when a listener session becomes available, paginated listening-history API/UI, compact subscription/favorite status endpoints, and real-listened-seconds weighting for category affinity.
- ListeningHistory checkpoints for the same user/episode are aggregated into an approximate session while the last checkpoint is within a 30-minute inactivity window. This is not audited unique-session analytics.
- Expanded catalog search to include podcast categories/tags and episode descriptions/creator names; podcast detail pages link their categories back to discovery filters.
- Added focused service tests and a dedicated static verification script.
- Queue and sleep timer are still in-memory; cross-device synchronization uses server progress on load/session restoration and is not live conflict-free multi-device synchronization.
- Dependency-aware typecheck, Prisma validation, Vitest and production Build remain pending because dependencies are not installed in this workspace. See `docs/release/phase-3-5-audio-listener-discovery-fa.md`.


## Phase 6–7 Audio Social & Production Hardening (2026-12-15)
- Added per-user/per-episode reactions with a composite database key and public aggregate counts.
- Added episode and public-playlist share controls; retained existing public playlist discovery and episode discussion systems.
- Added route-level throttles for sensitive social writes, bounded JSON request bodies, stricter production environment checks, production Swagger opt-in, protected process metrics, and web security headers.
- Added migration `20261215100000_phase6_7_episode_reactions`.
- Added Persian delivery documentation and static verification scripts.
- Static checks and syntax transpilation passed; full dependency-backed tests/build/Prisma validation remain to be run in an environment with installed dependencies and a database.


## Phase 8 — Listener Social Identity (2026-12-15)

- Added additive profile cover and independent privacy controls for interests, subscriptions/favorite creators, and public playlists.
- Added owner-scoped S3-compatible cover upload/confirm/delete endpoints and public cover delivery.
- Added validated interest selection APIs, blocked-user management endpoint, public profile enrichment, and UI controls for interests, blocked users, follow lists, and profile cover.
- Added `pnpm listener-identity:verify` and included it in CI.
- Static verifier: 15/15 checks passed in the authoring environment.
- Runtime verification remains pending: pnpm/dependencies are unavailable in this environment, so Prisma generation/validation, Vitest, typecheck, lint, and production build were not executed.
- Apply `20261215110000_phase8_listener_identity` only after a database backup and a successful Staging rehearsal.


## Phases 9–10 — Social Feed & Advanced Interactions (2026-12-15)

- Added following and public-discovery feeds with stable compound cursor pagination, interest-based podcast suggestions, incremental loading, post-detail and saved-post pages.
- Added public playlist sharing and opt-in per-event listening activity sharing. Listening history remains private by default; revoking consent soft-deletes previously shared listening-activity posts.
- Added post saves, repost commentary, comment reactions, @mentions with deduplicated notifications, owner-only edit/delete, user/post/comment reporting, and moderator hide/restore with audit logging.
- Added independent `moderationHiddenAt` fields so moderator restoration does not undo an author's own deletion. Blocked users are filtered from feeds, post visibility and comment lists.
- Added additive migration `20261215120000_phase9_10_social_expansion`, Persian architecture/release docs, patch notes, and `social-feed:verify` / `social-interactions:verify`.
- Static verification: all existing foundation/phase/audio/identity scripts passed; Phase 9 feed 18/18; Phase 10 interactions 17/17. TypeScript transpilation of 18 changed TS/TSX files produced zero syntax diagnostics.
- Dependency-aware typecheck, Vitest, Prisma generate/validate, database migration, lint and production build were not run because workspace dependencies and database services are unavailable in this authoring environment. Regenerate Prisma Client from the updated schema before runtime/build verification.

## Phase 11 — Direct Messaging (2026-12-15)

- Added text-only one-to-one conversations with canonical user-pair uniqueness, member-scoped authorization, per-member read cursors, inbox pagination, and 4,000-character message validation.
- Added recipient-controlled new-conversation privacy (`EVERYONE`, `FOLLOWING`, `NOBODY`; default `FOLLOWING`), with existing account block relationships enforced on all conversation access and sending.
- Added transactional `DIRECT_MESSAGE` notifications, conversation read acknowledgement, 30-second notification badge refresh, in-chat block/report controls, and a moderator-only preview of up to 30 messages for reported conversations.
- Added bilingual inbox and conversation routes, profile message entry point, privacy setting, and responsive styles. Attachments/media, groups, message requests, real-time sockets, E2EE, and delivery receipts are intentionally out of scope.
- Added migration `20261215130000_phase11_direct_messaging`, Persian architecture/release docs, service tests, and `pnpm messaging:verify` in CI.
- Static verification and syntax transpilation results are recorded in the Phase 11 release report. Prisma generate/validate, database migration, Vitest execution, full typecheck, lint, production build, and browser/runtime security tests remain pending in a dependency- and database-enabled environment.


## Phase 16 — Security and operational readiness (implementation authored)

- Added production TLS enforcement for PostgreSQL (`sslmode=require|verify-ca|verify-full`) and Redis (`rediss://`).
- Added redaction for CSRF and metrics-token request headers.
- Extended API readiness to PostgreSQL, Redis and S3-compatible object storage using a bounded signed bucket HEAD probe.
- Added Staging smoke checks, a k6 health-endpoint load profile, a disposable PostgreSQL restore-drill script, encrypted Production backup/restore support using age, and Phase 16 static verification.
- Added Persian security audit, infrastructure reliability, release runbook and delivery report documentation.
- Not performed in the authoring environment: dependency-aware lint/typecheck/unit tests, live MinIO/PostgreSQL/Redis integration, external security scan, k6 against deployed Staging, actual restore drill, or real Staging deployment. Those remain explicit acceptance gates.


## UI refresh — home hero, category chips and profile navigation (2026-12-25)

- Added a shared responsive category-chip rail with hidden browser scrollbars, smooth horizontal movement and glass directional controls. Applied to home, explore, podcast detail and social discovery.
- Replaced the home introduction hero with an interactive featured/popular podcast presentation. It uses featured catalog data first, then popular podcasts, then the general catalog fallback. Slide autoplay pauses for hover/focus and honors `prefers-reduced-motion`.
- The hero entrance sequence uses the browser Web Animations API (staggered timing/easing) rather than adding GSAP as a new dependency. This keeps the workspace lockfile unchanged and works without a registry download.
- Fixed follower/following profile navigation with Next.js `Link`. Accounts with a handle use the canonical handle route; accounts without a handle use a new public ID-based profile route and API lookup.
- Added API service tests for public ID lookup and private-profile concealment, plus `pnpm ui-refresh:verify` static checks (5/5 pass in this authoring environment).
- TypeScript/TSX syntax transpilation for all changed source/test files: 11 files, zero syntax diagnostics.
- Dependency-aware lint, typecheck, Vitest, production build and browser viewport/E2E checks remain unrun because `node_modules` is absent and pnpm could not be downloaded from the registry (DNS `EAI_AGAIN`).
- Other existing project static verifiers were also exercised; some report failures outside this UI-refresh scope. See `PATCH-NOTES-FA-HOME-HERO-CHIPS-PROFILE.md` for the precise verification boundary and manual acceptance checklist.
