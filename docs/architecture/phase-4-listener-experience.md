# Phase 4 — Listener Experience

## Scope

This phase implements discovery, catalog search, public podcast/episode/creator pages, public playlists, a personal listener library, favorites, subscriptions, listening history, continue-listening progress, and a data-backed listener dashboard. Creator Studio, community, moderation, and administration remain later phases.

## User-supplied schema integration

`apps/api/prisma/schema.prisma` starts from the exact uploaded `schema.prisma` and extends it with listener-owned relations and models. The uploaded identity, organization, podcast, episode, RSS, category, and tag fields are retained. New models:

- `PodcastSubscription`: user-to-podcast follows.
- `EpisodeFavorite`: user-to-episode favorites.
- `ListeningProgress`: one current resume position per user and episode.
- `ListeningHistory`: append-only listening events with actual listened seconds.
- `Playlist` and `PlaylistItem`: owned playlists with stable item order and visibility.
- `RecentlyViewedPodcast`: recent-view tracking table reserved for the next personalization increment.
- `UserCategoryInterest`: explainable category affinity increased by actual listening activity.

Every listener-owned query is scoped by authenticated `userId`; playlist item mutations verify playlist ownership before modifying items.

## Discovery and personalization

- Catalog search supports query, language, category, and pagination.
- Explore page displays categories, featured podcasts, latest episodes, trending episodes, and public playlists.
- Trending is calculated from persisted listening-history seconds over the preceding 30 days. When no events exist, the API returns an empty list and a reason; it does not invent rankings.
- Recommendations are rule-based and explainable: category interests derived from listening, excluding already-followed podcasts; before enough interest data exists, the fallback uses featured/recent public podcasts.
- Public podcast, episode, creator, and playlist pages use canonical locale URLs and dynamic metadata/Open Graph values.

## Listening and library

- Follow/unfollow podcast.
- Favorite/unfavorite episode.
- Persist playback progress and restore the last position on the episode page.
- Native HTML audio controls play the original RSS enclosure URL; no timer-based fake playback is used.
- Audio progress is synced at coarse checkpoints and on pause/end. Adjacent checkpoints for the same listener and episode are aggregated into one approximate listening session while the previous checkpoint is within 30 minutes. This is a practical sessionization heuristic, not audited unique-session analytics.
- Library includes subscriptions, favorites, history, and playlists.
- Playlist CRUD, visibility, adding/removing episodes, and complete-order reordering are supported. Reorder validation requires every item exactly once; updates use temporary negative positions to avoid unique-index collisions.
- Public playlists are listed; unlisted playlists are accessible only by their unguessable slug; private playlists are owner-only.

## API

Public:

- `GET /api/v1/catalog/categories`
- `GET /api/v1/catalog/podcasts` (query/language/category/page/limit)
- `GET /api/v1/catalog/podcasts/featured`
- `GET /api/v1/catalog/episodes/latest`
- `GET /api/v1/catalog/episodes/trending`
- `GET /api/v1/catalog/podcasts/:slug`
- `GET /api/v1/catalog/episodes/:id`
- `GET /api/v1/catalog/creators/:handle`
- `GET /api/v1/catalog/playlists` and `GET /api/v1/catalog/playlists/:slug`

Authenticated:

- `GET /api/v1/listener/dashboard`
- `GET /api/v1/listener/library`
- `GET /api/v1/listener/history?page=1&limit=20` (authenticated, paginated)
- `GET /api/v1/listener/podcasts/:podcastId/subscription` and `GET /api/v1/listener/episodes/:episodeId/favorite` (authenticated state checks)
- `GET /api/v1/listener/recommendations`
- `POST|DELETE /api/v1/listener/podcasts/:podcastId/subscribe`
- `POST|DELETE /api/v1/listener/episodes/:episodeId/favorite`
- `GET /api/v1/listener/progress/:episodeId`
- `POST /api/v1/listener/progress`
- `GET|POST /api/v1/listener/playlists` (GET by ID is owner-scoped)
- `PATCH|DELETE /api/v1/listener/playlists/:id`
- `POST /api/v1/listener/playlists/:id/items`
- `DELETE /api/v1/listener/playlists/:id/items/:itemId`
- `PATCH /api/v1/listener/playlists/:id/reorder`

## Migration compatibility note

The original Phase 3 migration is kept immutable. Its historical `EpisodeStatus` and `FeedSyncStatus` enum labels differ from the user-supplied Prisma schema. The Phase 4 migration performs a forward enum reconciliation. It deliberately aborts if existing rows use retired `SCHEDULED`, `ARCHIVED`, or `PARTIAL` values; it never silently maps or deletes content. If such rows exist, an explicit business-approved data migration is required before deployment.

## Known limitations

- The player on the episode detail page uses the browser's native audio element. A persistent global player, queue, speed controls, keyboard shortcuts, Media Session integration, and offline audio downloads are not part of this phase's delivered UI.
- Audio remains hosted by the original RSS publisher. Castaminofen does not yet ingest, transcode, or proxy media, and cannot guarantee that every publisher supports byte-range seeking or cross-origin playback.
- Recommendations are rule-based, not AI-powered.
- Creator public profile pages show public podcasts only; richer creator profiles are part of Creator Studio.
- Listening-history rows are approximate sessions grouped by a 30-minute inactivity window. They are not certified audience analytics and do not guarantee a unique human listening session.
