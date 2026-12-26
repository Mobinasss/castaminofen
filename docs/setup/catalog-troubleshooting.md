# Catalog troubleshooting — podcasts and episodes do not appear

1. Confirm the API is reachable at `http://localhost:4000/api/v1/health/live` (or the configured API host).
2. Confirm the web server can reach the API. For server-side Next.js fetches, set `API_BASE_URL` to the API address reachable from the web server/container. `NEXT_PUBLIC_API_BASE_URL` is the browser-facing fallback and should not be used as an internal container hostname.
3. Confirm `DATABASE_URL` points to the database that the API and RSS worker both use.
4. Start Redis and the RSS worker. The worker queues the enabled feed list at startup and processes it asynchronously. A successful `pnpm rss:enqueue` alone only enqueues jobs; it does not process them without the worker.
5. Inspect worker output for per-feed errors. Inspect `podcast_feeds.lastError`, `lastHttpStatus`, and `feed_sync_runs` for failed imports.
6. Public catalog endpoints intentionally show only podcasts with `status=PUBLISHED`, `visibility=PUBLIC`, and `deletedAt IS NULL`; episodes must have `status=PUBLISHED` and belong to a public podcast. Draft creator content is visible only inside Creator Studio.
7. Test the API directly:

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/catalog/podcasts
Invoke-RestMethod http://localhost:4000/api/v1/catalog/episodes/latest
```

If the API returns records but the web page is empty, inspect `API_BASE_URL` in the web server environment and its server logs. If the API returns empty arrays, inspect RSS worker state and publication/visibility fields rather than changing frontend rendering.
