# Persian Podcast Discovery — Repository Audit and Implementation Plan

## 1. Existing architecture

Castaminofen is a pnpm/Turbo monorepo with three runtime applications:

- `apps/api`: NestJS 12 API, Prisma 7, PostgreSQL, Redis-backed throttling, JWT cookies, and role guards.
- `apps/worker`: BullMQ worker using `pg` directly for RSS and audio jobs.
- `apps/web`: Next.js 16 App Router frontend with Persian/English localization and an existing admin console.
- `packages/ui`: shared UI primitives and design tokens.

The API is organized into feature modules (`catalog`, `admin`, `auth`, `listener`, `social`, etc.). The worker is intentionally small and uses raw SQL rather than Prisma. The web frontend uses `authenticatedRequest` for authenticated API calls and existing auth state from Zustand.

## 2. Relevant existing files

### API

- `apps/api/src/modules/app.module.ts`: global Nest module composition.
- `apps/api/src/database/prisma.service.ts`: Prisma PostgreSQL adapter.
- `apps/api/src/admin/admin.controller.ts`: authenticated admin endpoints and role metadata.
- `apps/api/src/admin/admin.service.ts`: admin queries, moderation, settings, and audit logging.
- `apps/api/src/common/guards/admin-roles.guard.ts`: global-role authorization.
- `apps/api/src/common/decorators/require-admin-roles.decorator.ts`: endpoint role metadata.
- `apps/api/src/catalog/catalog.service.ts`: public catalog behavior.
- `apps/api/prisma/schema.prisma`: canonical database schema.

### Worker

- `apps/worker/src/main.ts`: Redis/BullMQ startup, RSS scheduling, waveform jobs, and scheduled publishing.
- `apps/worker/src/rss/feed-processor.ts`: RSS/Atom parsing and database upsert.
- `apps/worker/src/rss/feed-processor.spec.ts`: RSS helper tests.
- `apps/worker/src/data/rss-sources.json`: existing seed RSS source definitions.

### Web

- `apps/web/src/app/[locale]/admin/page.tsx`: localized admin route.
- `apps/web/src/components/admin-console.tsx`: existing admin dashboard and section navigation.
- `apps/web/src/lib/auth-api.ts`: authenticated API request helper.
- `apps/web/src/lib/auth-store.ts`: auth state.
- `apps/web/src/app/globals.css` and `apps/web/src/app/shell.css`: existing visual system.

### Infrastructure

- `package.json`, `pnpm-workspace.yaml`, `turbo.json`: workspace scripts and task graph.
- `docker-compose.yml`: PostgreSQL, Redis, MinIO, API, web, and worker services.
- `.env.example`: documented runtime variables.
- `.github/workflows`: existing CI validation.

## 3. Existing RSS capabilities

The current RSS importer:

- Parses RSS 2.0, Atom, and RDF channel shapes using `fast-xml-parser`.
- Extracts podcast title, description, author, image, language, explicit flag, categories, and website.
- Extracts episode GUID, title, description, enclosure URL, MIME type, length, duration, image, explicit flag, and publication date.
- Upserts podcast/feed/episodes with GUID deduplication.
- Records `FeedSyncRun` history.
- Supports conditional GET headers.
- Handles 304 responses.
- Uses a PostgreSQL advisory transaction lock.

The importer currently has important limitations:

- It opens a database transaction before network I/O.
- `fetch` redirects are disabled, and hostname/IP SSRF validation is absent.
- Response size is checked only after `response.text()` has buffered the full body.
- It only supports a narrow URL check and does not validate DNS-resolved addresses.
- It does not implement a reusable provider abstraction or discovery persistence.
- It does not preserve source identities or discovery provenance.
- It does not classify language evidence beyond a basic Persian-script fallback.

## 4. Existing database structures

The canonical schema is `apps/api/prisma/schema.prisma`. Relevant models are:

- `Podcast`: catalog podcast metadata, unique slug/guid, language, author, website, artwork, status, and episode count.
- `Episode`: per-podcast GUID uniqueness, enclosure URL, MIME type, size, duration, artwork, season/episode numbers, and publication timestamps.
- `PodcastFeed`: unique original/canonical URL, ETag, Last-Modified, sync timestamps, HTTP status, error, and enabled flag.
- `FeedSyncRun`: feed synchronization status, counts, HTTP status, and errors.
- `AuditLog`: actor, action, target, metadata, organization, and timestamp.
- `UserRole`, `Role`, and `Permission`: existing global/organization authorization model.

The schema uses PostgreSQL-specific `Timestamptz`, JSON, and Prisma migrations. Existing migrations must remain immutable.

## 5. Existing worker behavior

`apps/worker/src/main.ts` creates:

- `rss-import`: RSS feed synchronization jobs.
- `audio-waveform`: waveform generation.
- `scheduled-publishing`: scheduled publishing poll.

RSS jobs are scheduled every six hours, with stable hashes, exponential backoff, bounded concurrency, and failure retention. The worker has no discovery queue or provider abstraction. Existing RSS source definitions are loaded from `apps/worker/src/data/rss-sources.json`.

## 6. Reusable components

The discovery engine should reuse:

- Existing `rss-import` queue and `processFeed`.
- Existing `PodcastFeed`, `FeedSyncRun`, `Podcast`, and `Episode` tables.
- Existing `AuditLog` and admin role guards.
- Existing `authenticatedRequest` and auth store.
- Existing admin console navigation and visual system.
- Existing `fast-xml-parser`, BullMQ, Redis, PostgreSQL, and NestJS dependencies.
- Existing RSS source definitions.

The implementation must not create a second podcast ingestion implementation.

## 7. Identified limitations

- The worker cannot currently access generated Prisma types and uses raw SQL.
- The API has no discovery-specific DTO/module.
- The web admin console is a large single component; discovery should be integrated as a new section rather than a separate app.
- API worker communication currently relies on Redis queue conventions, not a shared package.
- No provider credentials or Podcast Index configuration exist.
- Existing feed fetching does not protect against DNS rebinding or private-address redirects.
- The existing parser is not a complete RSS 1.0/Atom security boundary.

## 8. Implementation plan

1. Extend the Prisma schema with discovery source/run/candidate/identity/language/decision models.
2. Add a forward-only migration and seed discovery providers.
3. Add provider interfaces and concrete Apple Podcasts, Podcast Index, Shenoto, and Dotcast adapters.
4. Add a secure HTTP resolver that validates DNS/IPs, redirects, size, content type, timeout, and conditional GET.
5. Add a configurable Persian classifier with evidence and thresholds.
6. Add duplicate confidence, source identities, review, merge, and audit behavior.
7. Integrate approved candidates with `processFeed` and existing RSS importer.
8. Add BullMQ discovery/classification/deduplication queues and repeatable schedules.
9. Add authenticated Nest discovery API and DTO validation.
10. Add a Persian-first discovery center section to the existing admin console.
11. Add focused tests and run all available repository checks.

## 9. Database migration plan

Add one forward-only migration:

- Discovery source configuration and run history.
- Discovered podcast candidates and status.
- External source identities.
- Language assessments.
- Duplicate review/merge decisions.
- Discovery audit records using existing `AuditLog`.

New foreign keys must preserve existing podcast/feed records. Candidate-to-podcast relations use `SetNull` so candidates remain auditable if a podcast is deleted. Provider/external identities use a unique `(provider, externalId)` constraint. Feed URL and canonical URL are indexed for candidate lookup.

No existing table will be dropped or reset. Existing migrations remain unchanged.

## 10. Security considerations

- Validate URL protocol, credentials, ports, hostname, and resolved IP addresses.
- Reject private, loopback, link-local, reserved, multicast, cloud metadata, and IPv4-mapped IPv6 addresses.
- Re-resolve and validate every redirect destination to prevent DNS rebinding.
- Stream response bodies with a hard byte limit and decompression limit.
- Apply timeout, redirect count, and per-provider concurrency/rate limits.
- Sanitize feed descriptions and remove executable markup.
- Keep provider secrets in server-side environment variables.
- Never log API keys or external credentials.
- Restrict discovery administration to `SUPER_ADMIN` or `PLATFORM_ADMIN`.
- Validate DTOs and cap pagination.
- Preserve original enclosure URLs without downloading audio.

## 11. Testing strategy

Tests should cover:

- Persian character normalization, mixed text, English-title/Persian-description cases, thresholds, and evidence.
- Duplicate confidence and safe merge rules.
- Canonical URL normalization and SSRF rejection.
- Redirect validation and response-size enforcement.
- RSS parsing, duration parsing, metadata extraction, and sanitization.
- Provider response normalization, pagination, empty/error states, timeout, and rate limiting.
- Discovery job idempotency, retries, candidate persistence, classification routing, and importer integration.
- API authentication, authorization, pagination, filtering, manual discovery, decisions, and duplicate resolution.
- Admin dashboard loading, empty/error states, RTL behavior, filters, and actions.

Final verification will run Prisma format/validate, API and worker typechecks/builds, lint, unit tests, and web tests/build. Any unavailable external credential or infrastructure dependency will be reported explicitly.

## 12. Final implementation report

### پیاده‌سازی‌شده و تأییدشده

- مدل‌های Prisma برای منابع، اجراها، کاندیداها، هویت‌های خارجی، ارزیابی زبان و تصمیم‌های مدیریتی اضافه شدند.
- مهاجرت `20261225132000_persian_podcast_discovery` نوشته شد، روی PostgreSQL محلی اعمال شد و وضعیت Prisma به‌روز است.
- اسکریپت seed برای Apple Podcasts، Podcast Index و منابع RSS موجود اضافه شد و اجرا شد.
- Provider abstraction و adapterهای Apple Podcasts و Podcast Index پیاده شدند.
- Existing RSS sources به provider `SEED_RSS` وصل شدند.
- Manual discovery با source نوع `MANUAL` و همان pipeline کار می‌کند.
- Resolver امن RSS/Atom/RDF، normalizer URL، alternate feed extraction، validation و محدودیت اندازه پیاده شد.
- SSRF protection برای credential URLs، protocol، port، DNS resolve و IPهای private/loopback/link-local/reserved اضافه شد.
- Redirect destinations هر مرحله validate می‌شوند.
- Persian classifier چندسیگنالی، normalization، evidence، configurable weights/threshold و classification labels پیاده شد.
- Duplicate detection با canonical feed، external ID، title/author و website confidence پیاده شد.
- Candidate persistence، source identity، language assessment و automatic approval/review/reject routing پیاده شد.
- Existing `rss-import` queue و `processFeed` دوباره استفاده شدند.
- Network fetch از transaction خارج شد؛ transaction فقط برای advisory lock/upsert کوتاه است.
- `candidateId` به RSS importer وصل شد تا موفقیت import روی candidate ثبت شود.
- BullMQ queue `podcast-discovery`، full/incremental schedule، retry، concurrency و stable job IDs اضافه شدند.
- Nest discovery module، DTO validation، role guards، overview/source/candidate/run/review/duplicate/analytics/feed/manual endpoints اضافه شدند.
- Admin dashboard در existing admin console به‌صورت Persian-first RTL و tabbed discovery center اضافه شد.
- Dashboard برای overview، sources، candidates، review, duplicates، runs، analytics و feed health داده واقعی API می‌گیرد.
- Environment variables و provider credentials documentation به `.env.example` اضافه شد.
- Worker unit tests برای classifier، RSS resolver، SSRF، Apple provider و existing RSS behavior اجرا شدند.
- API discovery service test و existing API suite اجرا شدند.
- Web existing suite، typecheck و production build اجرا شدند.
- API، worker و web typecheck/build و lint اجرا شدند.

### مدل‌ها و مهاجرت

- `DiscoverySource`
- `DiscoveryRun`
- `DiscoverySourceRun`
- `DiscoveredPodcast`
- `PodcastSourceIdentity`
- `PodcastLanguageAssessment`
- `DiscoveryDecision`
- Migration: `apps/api/prisma/migrations/20261225132000_persian_podcast_discovery/migration.sql`

### API endpoints

- `GET /discovery/overview`
- `GET /discovery/sources`
- `POST /discovery/sources`
- `PATCH /discovery/sources/:id`
- `DELETE /discovery/sources/:id`
- `POST /discovery/sources/:id/run`
- `GET /discovery/sources/:id/history`
- `GET /discovery/candidates`
- `GET /discovery/candidates/:id`
- `POST /discovery/run`
- `GET /discovery/runs`
- `GET /discovery/runs/:id`
- `GET /discovery/review-queue`
- `POST /discovery/candidates/:id/approve`
- `POST /discovery/candidates/:id/reject`
- `POST /discovery/candidates/:id/reclassify`
- `GET /discovery/duplicates`
- `GET /discovery/duplicates/:id`
- `POST /discovery/duplicates/:id/merge`
- `POST /discovery/duplicates/:id/resolve`
- `GET /discovery/analytics/languages`
- `GET /discovery/analytics/sources`
- `GET /discovery/analytics/discovery`
- `GET /discovery/feeds/health`
- `POST /discovery/feeds/:id/sync`
- `POST /discovery/manual`

### Worker queues و schedules

- Queue موجود: `rss-import`
- Queue جدید: `podcast-discovery`
- Full discovery: هر 24 ساعت
- Incremental discovery: هر 6 ساعت
- RSS sync: schedule موجود هر 6 ساعت
- Retry: exponential backoff، stable job IDs، failure retention

### Providerها

- Shenoto: Provider `SHENOTO` افزوده شده؛ کاتالوگ عمومی `https://shenoto.net/` را می‌خواند، لینک‌های `/channel/podcast/` را پیدا می‌کند، متادیتای صفحه کانال و RSSهای عمومی (از جمله لینک‌های `https://shenoto.net/feed/{slug}` که در توضیحات کانال/قسمت‌ها دیده می‌شوند) را استخراج می‌کند. کانال بدون RSS معتبر با وضعیت `REVIEW` ذخیره می‌شود و وارد Import نمی‌شود. `channelUrls`، `catalogUrl` و `feedOverrides` در JSON منبع قابل تنظیم‌اند؛ `searchUrlTemplate` اختیاری است و باید `{query}` داشته باشد. endpoint رسمی جستجو حدس زده نشده است. راهنمای رسمی شنوتو درباره RSS پنل سازنده: https://shenoto.net/page/faq
- Apple Podcasts Search API: پیاده و با mock test تأیید شد؛ live credentials لازم نیست.
- Podcast Index: adapter و HMAC auth پیاده شد؛ برای live execution نیازمند API key/secret است.
- Seed RSS: از `apps/worker/src/data/rss-sources.json` استفاده می‌کند.
- Manual: URL feed/website/external را در همان pipeline می‌فرستد.

### Classification

- Explicit `fa` language: 40 امتیاز
- Persian title: 15
- Persian description: 15
- Episode titles/descriptions: 20
- Additional Persian-specific evidence: 10
- Thresholdهای پیش‌فرض: definite 85، likely 60، uncertain 30
- Arabic-only evidence به تنهایی کافی نیست.
- Persian/Arabic variants، ZWNJ و HTML markup normalize می‌شوند.

### Duplicate detection

- Exact canonical feed: 95
- Exact platform external ID: 95
- Similar title+author: 82
- Same website+similar title: 78
- Similar title: 55
- Candidates با confidence >=90 به status DUPLICATE می‌روند؛ merge خودکار انجام نمی‌شود.
- Manual merge identities و episodes را بدون حذف source podcast منتقل می‌کند؛ GUID conflicts حفظ می‌شوند.

### Dashboard

- `PersianPodcastDiscoveryCenter` به admin console متصل شد.
- Tabs: overview، sources، candidates، review، duplicates، runs، analytics، feeds
- Actions: run source، enable/disable، manual discovery، approve/reject، mark separate، merge، sync feed
- Loading/error/empty states، RTL، dark mode compatibility و responsive existing admin classes استفاده شده‌اند.

### امنیت

- URL protocol/credential/port validation
- DNS resolution و private/reserved IP rejection
- IPv4-mapped IPv6 private rejection
- Redirect-by-redirect validation
- Streaming response size limit
- Identity pinning through Node HTTP lookup
- Conditional GET headers
- HTML/script stripping
- Secrets only in server-side environment
- Admin role guard
- DTO validation
- Metadata-only ingestion؛ audio file download ندارد

### تست‌ها و نتایج دقیق

- Worker: `7` test files، `22` tests — همه پاس
- API: `15` test files، `99` tests — همه پاس
- Web: `5` test files، `14` tests — همه پاس
- API lint: پاس
- Worker lint: پاس
- Web lint: پاس
- API typecheck: پاس
- Worker typecheck: پاس
- Web typecheck: پاس
- API build: پاس
- Worker build: پاس
- Web production build: پاس
- Prisma schema validate: پاس
- Prisma migrate deploy: `20` migrations، همه apply شدند
- Prisma migrate status: database schema up to date

### متغیرهای محیطی

- `PODCAST_DISCOVERY_ENABLED`
- `PODCAST_DISCOVERY_FULL_INTERVAL_HOURS`
- `PODCAST_DISCOVERY_INCREMENTAL_INTERVAL_HOURS`
- `PODCAST_DISCOVERY_AUTO_APPROVE_THRESHOLD`
- `PODCAST_DISCOVERY_REVIEW_THRESHOLD`
- `PODCAST_DISCOVERY_MAX_CONCURRENCY`
- `PODCAST_DISCOVERY_MAX_PAGES`
- `PODCAST_DISCOVERY_REQUEST_TIMEOUT_MS`
- `PODCAST_DISCOVERY_MAX_FEED_SIZE_BYTES`
- `APPLE_PODCASTS_DISCOVERY_ENABLED`
- `PODCAST_INDEX_DISCOVERY_ENABLED`
- `PODCAST_INDEX_API_KEY`
- `PODCAST_INDEX_API_SECRET`
- `SHENOTO_DISCOVERY_ENABLED`
- `SHENOTO_DISCOVERY_SEARCH_URL_TEMPLATE` (اختیاری)
- `SHENOTO_DISCOVERY_CHANNEL_URLS` (اختیاری)

### Deployment

1. `pnpm install --frozen-lockfile`
2. `pnpm --filter @castaminofen/api db:generate`
3. `pnpm --filter @castaminofen/api db:deploy`
4. `pnpm --filter @castaminofen/api discovery:seed`
5. Worker را با Redis و DATABASE_URL شروع کنید.
6. API را شروع کنید.
7. Web را build/start کنید.

برای production، secrets را از secret manager تزریق کنید و `.env` واقعی را commit نکنید.

### پیاده‌سازی‌شده اما runtime-tested نشده

- End-to-end live Apple/Podcast Index calls
- Full Redis/BullMQ pipeline with real worker
- Full API-to-worker queue roundtrip
- Live manual discovery through API
- Live merge with real podcast/episode conflicts

### Blocked by external dependencies

- Podcast Index live execution: credentials missing.
- Live third-party provider behavior: external network/API credentials not available.

### Remaining work / limitations

- Full RSS 1.0/RDF test coverage remains limited.
- DNS rebinding protection is strengthened by pinned lookup, but a fully independent HTTP client with connection pinning still deserves production hardening.
- Podcast Index is implemented but not live-tested.
- API manual source currently uses one shared `manual-discovery` source and config array.
- Dashboard candidate details currently render structured JSON rather than a fully bespoke metadata layout.
- Frontend component tests for discovery center are not present.
- Full worker integration tests with real Redis/PostgreSQL are not present.
- Source-specific quotas and provider health history are not persisted beyond source run history.

### فایل‌های اضافه‌شده

- `apps/api/prisma/migrations/20261225132000_persian_podcast_discovery/migration.sql`
- `apps/api/scripts/seed-discovery-sources.ts`
- `apps/api/src/discovery/discovery.controller.ts`
- `apps/api/src/discovery/discovery.dto.ts`
- `apps/api/src/discovery/discovery.module.ts`
- `apps/api/src/discovery/discovery.service.ts`
- `apps/api/src/discovery/discovery.service.spec.ts`
- `apps/worker/src/discovery/classification.ts`
- `apps/worker/src/discovery/classification.spec.ts`
- `apps/worker/src/discovery/duplicate-detection.ts`
- `apps/worker/src/discovery/pipeline.ts`
- `apps/worker/src/discovery/rss-resolver.ts`
- `apps/worker/src/discovery/rss-resolver.spec.ts`
- `apps/worker/src/discovery/secure-http.ts`
- `apps/worker/src/discovery/secure-http.spec.ts`
- `apps/worker/src/discovery/types.ts`
- `apps/worker/src/discovery/providers/apple-podcasts.ts`
- `apps/worker/src/discovery/providers/apple-podcasts.spec.ts`
- `apps/worker/src/discovery/providers/podcast-index.ts`
- `apps/worker/src/discovery/providers/seed-rss.ts`
- `apps/web/src/components/persian-podcast-discovery-center.tsx`
- `packages/ui/src/index.tsx`
- `packages/ui/src/tokens.css`
- `docs/PERSIAN-PODCAST-DISCOVERY-IMPLEMENTATION.md`

### فایل‌های تغییر یافته

- `.env.example`
- `apps/api/package.json`
- `apps/api/prisma/schema.prisma`
- `apps/api/src/modules/app.module.ts`
- `apps/web/messages/en.json`
- `apps/web/messages/fa.json`
- `apps/web/src/components/admin-console.tsx`
- `apps/worker/src/main.ts`
- `apps/worker/src/rss/feed-processor.ts`
- `packages/ui/package.json`
- `pnpm-lock.yaml`
