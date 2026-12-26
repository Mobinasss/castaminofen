# Phase 4 Listener API contract

All successful responses use the platform `{ data, meta }` envelope. Listener routes require a valid bearer access token and an active database session. The authenticated user ID is taken from the validated token/session, never from request input.

## Discovery

`GET /catalog/podcasts?q=&language=&category=&page=1&limit=20` searches public published podcasts. `GET /catalog/episodes/latest` returns published episodes. `GET /catalog/episodes/trending` ranks the preceding 30 days by persisted listened seconds and returns an explicit empty basis when no listening data exists.

## Library and playback

- Subscribe and favorite operations are idempotent upserts/deletes.
- Progress accepts `{ episodeId, positionSeconds, durationSeconds?, listenedSeconds? }`; position is bounded and checked against known duration. Progress is stored per user and episode and restored when playback starts on another device. Concurrent devices currently use last-server-write-wins; there is no live conflict-free sync.
- Progress and history writes reject unpublished episodes and podcasts.
- A completion timestamp is set near the end of the known episode duration; the resume list excludes completed episodes.
- User history, progress, favorites, subscriptions, and playlist reads are always filtered by the authenticated `userId`.
- `GET /listener/history?page=1&limit=20` returns paginated listening history. Adjacent checkpoints for one user/episode are grouped while the previous checkpoint is no more than 30 minutes old; this is an approximate sessionization window, not certified unique-listener analytics.
- `GET /listener/podcasts/:podcastId/subscription` and `GET /listener/episodes/:episodeId/favorite` return the authenticated user's current follow/save state without loading the complete library.

## Playlists

Visibility values: `PRIVATE`, `UNLISTED`, `PUBLIC`. A private playlist is only returned through owner-scoped listener endpoints. Public and unlisted playlists may be read by slug; only public playlists appear in discovery. Playlist item addition validates that the episode is public. Reorder accepts the complete item-ID permutation, rejecting missing, duplicate, or foreign IDs.
