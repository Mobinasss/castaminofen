# Phase 0 — Final architecture decision record

**Status:** Approved product decisions applied; implementation proceeds incrementally.  
**Product hierarchy:** Premium Audio Platform → Professional Creator Platform → Social Audio Ecosystem.

## Confirmed product scope

- **Platform:** Web + PWA. Responsive web is the primary product surface; PWA installability and a limited offline navigation fallback are foundational. Offline audio downloads and native mobile apps are not part of Phase 1.
- **Creator collaboration:** Teams are supported from the beginning. Creator organizations/workspaces own podcasts and episodes. Users join through memberships and invitations, with scoped roles and permissions. Multiple organization membership is supported.
- **Monetization:** Deferred. No checkout, billing provider, paid plan, or live revenue reporting is represented as available in the foundation. The future entitlement boundary is kept separate from catalog and playback.
- **Locales:** English (`en`, LTR) and Persian (`fa`, RTL) are first-class from the start.

## Architecture

A modular monolith with three runtime applications:

1. `apps/web` — Next.js App Router, React, strict TypeScript, Tailwind-compatible design tokens, next-intl, server components by default.
2. `apps/api` — NestJS REST API; PostgreSQL is authoritative for product data; authorization enforced in service/use-case boundaries.
3. `apps/worker` — background jobs using BullMQ/Redis for media processing, scheduled publishing, analytics aggregation and notification fan-out.

Supporting infrastructure: PostgreSQL, Redis, S3-compatible storage (MinIO locally), FFmpeg in media-processing phase, Docker Compose and CI.

## Team-domain model

```text
User ──< CreatorMembership >── CreatorOrganization ──< Podcast ──< Episode
                   │                    │
                   └── scoped role       └── CreatorInvitation
```

A creator profile is a public identity, not a workspace. Workspace membership is the authorization source for collaborative content. Invitation tokens are hashed, expiring and single-use. Ownership transfer and member removal are audited operations.

## Monetization boundary

Billing is a later bounded domain. Future provider-specific customer/subscription/payment records feed a provider-neutral entitlement service. Listening progress, catalog publication and team membership do not depend directly on payment-provider data.

## PWA/security boundary

The Phase 1 service worker may provide a generic offline navigation fallback only. It must not cache authenticated API responses, private creator drafts, signed URLs or audio. Audio offline support requires separate rights, encryption/storage, eviction and entitlement design.

## Remaining external dependencies

Production object storage/CDN, transactional email provider, domain topology, audio profile/limits, legal/privacy retention policy and content takedown workflow remain open operational choices. Local development uses development-only MinIO credentials.

## Phase gates

- Phase 1: repository and runtime foundation, responsive shell, bilingual direction, theme tokens, local infrastructure and baseline checks.
- Phase 2: organization/team-aware identity, schema, sessions, RBAC and auth.
- Phase 3: podcast/episode catalog, uploads, processing, real playback and listening state.
- Phase 4: discovery and listener library.
- Phase 5: creator studio and trustworthy analytics.
- Phase 6: community and social audio.
- Phase 7: administration and moderation.
- Phase 8: production hardening, accessibility, performance and release evidence.
