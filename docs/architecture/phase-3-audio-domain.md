# Phase 3 — Core audio domain and RSS catalog

## Scope

Phase 3 adds the first usable content domain on top of Phase 2 identity and creator workspaces:

- Podcast, episode, category, tag, RSS source and feed-sync history records.
- Public catalog read APIs and organization-scoped creator podcast/episode creation.
- RSS ingestion worker using BullMQ, PostgreSQL and conditional HTTP requests.
- Initial RSS registry sourced from the user's `rss-feeds.txt`.
- Six-hour recurring synchronization with retries, bounded concurrency and failure history.

## Data model

`Podcast` is the catalog/show aggregate. It can belong to a creator organization and an account, and contains language, author, artwork, description, publication status and visibility. `Episode` belongs to one podcast and stores the stable source GUID, audio enclosure URL, MIME type, byte size, duration, artwork, numbering, explicit flag and publication date. A unique `(podcastId, guid)` key makes imports idempotent.

`PodcastFeed` stores the canonical RSS URL, ETag/Last-Modified validators, fetch schedule, HTTP status and last error. `FeedSyncRun` is the operational history for each attempt. Categories and tags are many-to-many with podcasts; categories support parent/child nesting.

## RSS import behavior

- `apps/worker/src/data/rss-sources.json` is the normalized source registry.
- The input file contains 17 URL lines; the Castbox HTTP/HTTPS entries resolve to the same canonical source, leaving 16 unique feeds.
- The worker enqueues each source on startup and schedules a recurring sync every six hours.
- HTTP ETag and Last-Modified validators are used; `304 Not Modified` does not re-import items.
- RSS 2.0 and Atom are supported. Episode records are upserted by source GUID; repeated runs update metadata rather than duplicate content.
- Failed sources are retained as private draft placeholders with a failure record, not exposed in public catalog results. Queue retry/backoff is enabled.
- XML is capped at 20 MiB and fetches have a 25-second timeout. Feed content is treated as untrusted input; descriptions are stripped of active HTML before storage.
- Audio files are not copied or re-hosted. The catalog stores the source enclosure URL and metadata, preserving the publisher's hosting and rights. Playback should stream from the publisher URL unless a separate rights/ingestion agreement is established.

## API surface

Public:
- `GET /api/v1/catalog/categories`
- `GET /api/v1/catalog/podcasts?q=&language=&category=&page=&limit=`
- `GET /api/v1/catalog/podcasts/:slug`
- `GET /api/v1/catalog/episodes/:id`

Creator (Bearer auth + organization permission):
- `POST /api/v1/organizations/:organizationId/podcasts` — `podcast.create`
- `PATCH /api/v1/organizations/:organizationId/podcasts/:podcastId` — `podcast.update`
- `POST /api/v1/organizations/:organizationId/podcasts/:podcastId/episodes` — `podcast.update`

New creator podcasts start as DRAFT. They become publicly discoverable after a creator explicitly publishes them. RSS-sourced feeds are published after a successful parse.

## Initial sources

The 16 canonical URLs are recorded in `apps/worker/src/data/rss-sources.json`. The source list is also preserved as uploaded at conversation level; the registry is generated from that file and deduplicated by normalized scheme/host/path.

## Operational commands

```bash
pnpm infra:up
pnpm db:generate
pnpm db:deploy
pnpm --filter @castaminofen/worker dev
# Or enqueue a one-off batch while the worker is running:
pnpm rss:enqueue
```

The worker needs the root `.env` with valid `DATABASE_URL` and `REDIS_URL`. It loads this file in local development. For production, inject secrets through the deployment secret manager.

## Acceptance status

Implementation and migration files are authored. The authoring sandbox did not provide a running PostgreSQL/Redis service or dependency installation, and direct RSS endpoint fetches were inaccessible from this environment. Therefore no claim is made that these 16 feeds have already been fetched into a live database here. They are configured as the initial import batch and will be materialized when the worker runs in a network-enabled environment after applying the migration.
