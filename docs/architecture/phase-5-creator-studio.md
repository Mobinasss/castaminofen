# Phase 5 — Creator Studio Architecture

## Scope

Creator Studio is organization-scoped. The authenticated user selects one of their active creator organizations; every studio read and write is scoped by `organizationId` and checked by `AccessTokenGuard` plus `PermissionsGuard` on the API. The browser does not supply or decide permissions.

## API surface

- `GET /api/v1/organizations/:organizationId/studio/overview` — requires `analytics.read`.
- `GET /api/v1/organizations/:organizationId/studio/podcasts` — requires `podcast.read`.
- `GET /api/v1/organizations/:organizationId/studio/episodes` — requires `podcast.read`.
- `PATCH /api/v1/organizations/:organizationId/studio/episodes/:episodeId` — requires `podcast.update`.
- `DELETE /api/v1/organizations/:organizationId/studio/episodes/:episodeId` — requires `podcast.update`.
- Existing organization podcast create/update and episode create endpoints remain the write path for those entities.

## Analytics semantics

The overview aggregates persisted `ListeningHistory` checkpoints from the last 30 days for podcasts belonging to the selected organization. `distinctListeners30d` counts distinct authenticated user accounts represented in those rows. Checkpoints are not verified unique listening sessions, downloads, monetized listens, or audited audience reach; the UI and API preserve that distinction.

## Publication semantics

Podcasts are visible in public catalog queries only when `status=PUBLISHED`, `visibility=PUBLIC`, and `deletedAt IS NULL`. Episodes are visible only when `status=PUBLISHED` and their parent podcast is public. Creator-created episodes must have an audio URL before publication. Publishing/unpublishing updates the parent podcast's `totalEpisodes` counter transactionally.

## Explicitly incomplete

- Direct binary upload to MinIO and media processing/transcoding are not implemented in this phase slice. An episode can currently reference a validated HTTP(S) audio URL; the UI labels this as an audio URL, not a completed upload.
- Scheduled publication/calendar is not implemented. Immediate draft/publish transitions are implemented.
- Rich creator profile editing and organization/team settings remain pending.
- No revenue, download, or monetization analytics are presented.
