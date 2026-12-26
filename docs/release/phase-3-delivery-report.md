# Castaminofen — Phase 3 delivery report

**Status:** Core audio domain, catalog API and RSS worker implementation authored. Runtime/database/RSS acceptance is pending.

## Delivered

- Prisma models and PostgreSQL migration for podcasts, episodes, feed sources, feed sync runs, categories, tags and join tables.
- Public catalog read API with search, language/category filters and pagination.
- Organization-permission-protected creator podcast and episode creation/update.
- RSS 2.0 and Atom ingestion worker using BullMQ, PostgreSQL and `fast-xml-parser`.
- Initial import registry generated from the uploaded `rss-feeds.txt`; 17 lines normalize to 16 unique canonical feed URLs.
- RSS source deduplication, GUID-based episode upsert, ETag/Last-Modified conditional fetch, six-hour schedule, retries/backoff, source-level advisory locks and feed-sync history.
- Feed XML size and request timeout bounds; description HTML stripping; failed source placeholders remain private drafts.
- Audio enclosure URLs are retained; no external audio is copied or re-hosted.
- Docker Compose, `.env.example` and pnpm version aligned with the supplied `docker.zip`.

## Static checks actually run

| Check | Result |
|---|---:|
| Foundation checks | 13/13 passed |
| Phase 2 static checks | 31/31 passed |
| Phase 3 static checks | 12/12 passed |
| TypeScript/TSX syntax transpilation | 61 files, 0 syntax diagnostics |
| RSS registry JSON | 16 entries, 16 unique canonical URLs |
| Project package JSON parsing | Passed |

## Not run / not claimed

- pnpm dependency installation and lockfile generation.
- Prisma CLI schema validation/client generation.
- PostgreSQL migration application or database integration tests.
- Worker execution against real RSS publishers.
- API/worker typecheck, unit tests, lint, production build or browser acceptance.
- A live content count (podcasts/episodes) from these feeds.

The authoring environment has Node 22.16 and TypeScript available, but `pnpm` and Docker are unavailable. The network path used to fetch publisher RSS endpoints was inaccessible. The feed registry and automatic import pipeline are implemented, but the initial content has not been fetched into a live database in this environment.

## Required acceptance sequence

```bash
cp .env.example .env
pnpm install
# Review and commit pnpm-lock.yaml
pnpm infra:up
pnpm db:generate
pnpm db:deploy
pnpm --filter @castaminofen/worker dev
```

Verify `feed_sync_runs`, `podcasts`, and `episodes` in PostgreSQL; check failed sources in `podcast_feeds.lastError`. Then run API and web tests/typecheck/build, and verify catalog endpoints against the imported records.
