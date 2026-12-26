# راهنمای عملیات جمع‌آوری محتوای پادکست فارسی Castaminofen

- **نام پروژه:** Castaminofen
- **زبان سند:** فارسی
- **تاریخ تهیه سند:** 2026-12-25
- **هدف سند:** راه‌اندازی، اجرای دستی و خودکار، مدیریت، پایش و عیب‌یابی جمع‌آوری پادکست‌های فارسی با استفاده از وضعیت واقعی Repository
- **محدوده پوشش:** `apps/api`، `apps/worker`، `apps/web`، `packages`، Prisma، Docker Compose، CI، Environment، Discovery، RSS Importer، RSS Publisher و پنل مدیریت
- **وضعیت اعتبارسنجی سند:** ممیزی ایستا و تطبیق مسیرها/دستورات انجام شده است. دستورات فقط در مواردی اجرا شده‌اند که در بخش «اعتبارسنجی» ذکر شده است.
- **هشدار:** دستورات به `.env` واقعی، وضعیت PostgreSQL/Redis و دسترسی شبکه محیط اجرا وابسته‌اند. قبل از اجرای هر دستور، Environment و داده‌های Production را بررسی کنید.

> **قاعده وضعیت‌ها**
>
> - **موجود و قابل استفاده:** در کد فعلی وجود دارد و با تنظیمات صحیح قابل اجراست.
> - **نیازمند تنظیمات:** در کد وجود دارد اما به مقدار محیطی، Credential یا تصمیم عملیاتی نیاز دارد.
> - **پیاده‌سازی نشده:** در Repository وجود ندارد و نباید مانند قابلیت آماده معرفی شود.

---

## فهرست

1. [هدف و دامنه](#هدف-و-دامنه)
2. [نتیجه ممیزی Repository](#نتیجه-ممیزی-repository)
3. [نمای کلی سیستم جمع‌آوری محتوا](#نمای-کلی-سیستم-جمعآوری-محتوا)
4. [پیش‌نیازها](#پیشنیازها)
5. [Environment Variables](#environment-variables)
6. [راه‌اندازی پروژه از صفر](#راهاندازی-پروژه-از-صفر)
7. [چگونه پادکست‌های فارسی را پیدا و وارد Castaminofen کنیم؟](#چگونه-پادکستهای-فارسی-را-پیدا-و-وارد-castaminofen-کنیم)
8. [درون‌ریزی Episodeها و Metadata](#درونریزی-episodeها-و-metadata)
9. [Workerها و Queueها](#workerها-و-queueها)
10. [اجرای دستی و خودکار](#اجرای-دستی-و-خودکار)
11. [آموزش پنل مدیریت](#آموزش-پنل-مدیریت)
12. [امنیت، محدودیت‌ها و حقوق محتوا](#امنیت-محدودیتها-و-حقوق-محتوا)
13. [مانیتورینگ و عیب‌یابی](#مانیتورینگ-و-عیبیابی)
14. [سناریوی کامل از صفر تا اولین پادکست](#سناریوی-کامل-از-صفر-تا-اولین-پادکست)
15. [چک‌لیست‌های عملیاتی](#چکلیستهای-عملیاتی)
16. [قابلیت‌هایی که برای تکمیل سیستم باقی مانده‌اند](#قابلیتهایی-که-برای-تکمیل-سیستم-باقی-ماندهاند)
17. [واژه‌نامه](#واژهنامه)

---

## هدف و دامنه

این سند برای یک توسعه‌دهنده تازه‌وارد نوشته شده است تا بتواند:

- زیرساخت محلی را آماده کند؛
- API، Worker و Web را اجرا کند؛
- منابع کشف را فعال کند؛
- پادکست‌های فارسی را کشف، طبقه‌بندی، Deduplicate و وارد کند؛
- `Episode`ها را به صورت **Metadata Only** وارد کند؛
- تصمیم‌های مدیر را ثبت کند؛
- Feedهای خراب، Queueهای باقی‌مانده و خطاهای Worker را بررسی کند؛
- Catalog و RSS Publisher را کنترل کند.

این سند فقط یک راهنمای عملیاتی است. هیچ منطق برنامه، Migration، API، Queue یا داده‌ای تغییر نمی‌کند.

---

## نتیجه ممیزی Repository

### ساختار واقعی

| جزء | وضعیت واقعی |
|---|---|
| Monorepo | **موجود:** pnpm Workspace + Turborepo؛ `pnpm-workspace.yaml` شامل `apps/*` و `packages/*` |
| `apps/api` | **موجود:** NestJS 12، Prisma 7، PostgreSQL |
| `apps/worker` | **موجود:** BullMQ، `pg`، `fast-xml-parser` |
| `apps/web` | **موجود:** Next.js 16، React 19، next-intl |
| `packages/config` | **موجود:** تنظیمات مشترک TypeScript |
| `packages/ui` | **موجود:** UI مشترک |
| Docker Compose | **موجود:** فقط PostgreSQL 17، Redis 7 و MinIO؛ API/Web/Worker در Compose نیستند |
| CI | **موجود:** `.github/workflows/ci.yml` برای lint/typecheck/test/build؛ Deployment/CD پیاده‌سازی نشده |
| Environment | **موجود:** `.env.example` و `.env`؛ متغیرهای Discovery فقط در `.env.example` هستند |
| Documentation | **موجود:** مجموعه `docs` و سند `docs/PERSIAN-PODCAST-DISCOVERY-IMPLEMENTATION.md` |

### اجزای جمع‌آوری واقعی

- **Discovery API:** `apps/api/src/discovery/discovery.controller.ts` و `discovery.service.ts`
- **Discovery Worker:** `apps/worker/src/discovery/pipeline.ts`
- **Providers:** Apple Podcasts، Podcast Index، Shenoto، Dotcast و Seed RSS
- **RSS Resolver:** `apps/worker/src/discovery/rss-resolver.ts`
- **SSRF Protection:** `apps/worker/src/discovery/secure-http.ts`
- **Persian Classification:** `apps/worker/src/discovery/classification.ts`
- **Duplicate Detection:** `apps/worker/src/discovery/duplicate-detection.ts`
- **RSS Importer:** `apps/worker/src/rss/feed-processor.ts`
- **RSS Publisher:** `apps/api/src/catalog/catalog.service.ts` و `catalog.controller.ts`
- **Admin Discovery Center:** `apps/web/src/components/persian-podcast-discovery-center.tsx`
- **Database:** `apps/api/prisma/schema.prisma`

### مواردی که در کد نیستند

- Provider عمومی وب‌سایت ناشر وجود ندارد؛ اما Providerهای مستقل Shenoto و Dotcast کاتالوگ‌ها و صفحات عمومی خود را می‌خوانند.
- هیچ UI برای ایجاد منبع جدید وجود ندارد؛ API `POST /discovery/sources` دارد اما پنل فقط Manual URL، Toggle و JSON Configuration دارد.
- هیچ صفحه Dedicated برای `Sync History` وجود ندارد؛ UI تب «Sync history» در واقع `GET /discovery/runs` را می‌خواند.
- هیچ UI برای `reclassify` وجود ندارد؛ Endpoint آن موجود است.
- هیچ UI برای وارد کردن دلیل تصمیم وجود ندارد؛ API reason می‌پذیرد اما UI `{}` ارسال می‌کند.
- هیچ UI برای مقایسه دو‌طرفه Duplicate وجود ندارد؛ فقط جزئیات JSON و Merge/Mark Separate دارد.
- هیچ Dead-letter UI، BullMQ Dashboard یا Job Inspector در پروژه وجود ندارد.
- هیچ RSS Publisher جداگانه برای محتوای واردشده وجود ندارد؛ Publisher عمومی Catalog است.

---

## نمای کلی سیستم جمع‌آوری محتوا

جریان واقعی پروژه به شکل زیر است:

1. `DiscoverySource`ها از PostgreSQL خوانده می‌شوند.
2. Worker، Provider مناسب را انتخاب می‌کند (`APPLE_PODCASTS`، `PODCAST_INDEX`، `SHENOTO`، `DOTCAST`، `SEED_RSS` یا `MANUAL`).
3. Provider Candidateها را برمی‌گرداند.
4. Candidate در `discovered_podcasts` با unique `(sourceId, externalId)` ذخیره می‌شود.
5. `resolveFeed` Feed یا وب‌سایت را با `safeHttpFetch` دریافت و validate می‌کند.
6. `classifyPersian` امتیاز و classification می‌سازد.
7. `detectDuplicate` با canonical Feed، Provider ID و Metadata بررسی می‌شود.
8. وضعیت Candidate یکی از `APPROVED`، `REVIEW`، `REJECTED`، `DUPLICATE` یا `FAILED` می‌شود.
9. فقط `APPROVED` یک Job به Queue `rss-import` می‌فرستد.
10. RSS Worker، Podcast، Feed و Episodeها را با raw SQL در PostgreSQL upsert می‌کند.
11. Catalog عمومی پادکست را نمایش می‌دهد.
12. Publisher عمومی `/api/v1/feeds/:slug` یک RSS 2.0 برای Podcast `PUBLISHED` و `PUBLIC` تولید می‌کند.

```mermaid
flowchart LR
  A[مدیر یا Scheduler] -->|API یا BullMQ| B[podcast-discovery Queue]
  B -->|Worker| C[processDiscoveryRun]
  C --> D{Provider}
  D -->|خودکار| E[Apple Podcasts]
  D -->|نیازمند Credential| F[Podcast Index]
  D -->|موجود| G[Seed RSS / Manual]
  E --> H[Candidate]
  F --> H
  G --> H
  H -->|PostgreSQL| I[discovered_podcasts]
  H --> J[resolveFeed + SSRF guard]
  J -->|خودکار| K[Persian classification]
  K --> L[Duplicate detection]
  L --> M{تصمیم}
  M -->|score >= threshold| N[APPROVED]
  M -->|Review threshold| O[REVIEW]
  M -->|duplicate >=90| P[DUPLICATE]
  M -->|باقی| Q[REJECTED/FAILED]
  O -->|دخالت مدیر| R[Approve/Reject/Reclassify]
  R --> N
  N -->|BullMQ| S[rss-import Queue]
  S -->|Worker| T[processFeed]
  T -->|PostgreSQL| U[Podcast + PodcastFeed + Episode]
  U --> V[Catalog API]
  U --> W[RSS Publisher]
```

**نکته مهم:** بخش‌های `REVIEW` و `DUPLICATE` در کد فعلی به‌صورت خودکار وارد `rss-import` نمی‌شوند؛ فقط `APPROVED` یا تصمیم مدیر `approve` Job را اضافه می‌کند.

---

## پیش‌نیازها

### Node.js و pnpm

- **Node.js:** `>=22.12`؛ CI از Node 22.16 استفاده می‌کند.
- **pnpm:** نسخه قفل‌شده `10.32.1` در `package.json`.
- **چرایی:** API، Worker، Web و Workspace با pnpm و Turborepo اجرا می‌شوند.
- **هزینه:** رایگان.
- **حساب:** لازم نیست.
- **بررسی:** `node --version` و `pnpm --version`.

### Git

- برای Clone و کنترل نسخه لازم است.
- رایگان و بدون حساب برای Repository عمومی.
- بررسی: `git --version`.

### Docker Engine و Docker Compose

- **کاربرد:** PostgreSQL، Redis و MinIO.
- **هزینه:** Docker Engine رایگان است؛ Docker Desktop ممکن است پولی باشد.
- **حساب:** برای Docker Hub معمولاً لازم نیست؛ Imageها ممکن است نیازمند دسترسی شبکه باشند.
- **بررسی:** `docker --version` و `docker compose version`.

### PostgreSQL

- `docker-compose.yml` از `postgres:17-alpine` استفاده می‌کند.
- Host port: `5432`.
- Database: `castaminofen`؛ User: `audio`.
- **موجود و قابل استفاده:** Compose و Prisma.
- **بررسی:** `docker compose exec postgres pg_isready -U audio -d castaminofen`.

### Redis

- `docker-compose.yml` از `redis:7-alpine` استفاده می‌کند.
- Host port: `6390`؛ Container port: `6379`.
- BullMQ، throttling API و Cache از Redis استفاده می‌کنند.
- **بررسی:** `docker compose exec redis redis-cli ping`.

### MinIO/S3

- API readiness برای `S3_ENDPOINT` بررسی می‌کند.
- Compose MinIO را روی `9000` و Console را روی `9001` اجرا می‌کند.
- برای جمع‌آوری پادکست، `S3` به معنای دانلود فایل صوتی نیست؛ فقط برای API readiness و قابلیت‌های دیگر است.
- **بررسی:** `curl -I http://localhost:9000/minio/health/live`.

### سرویس‌های خارجی کشف

| منبع | وضعیت در پروژه | API Key | اطلاعات واقعی |
|---|---|---|---|
| Apple Podcasts Search API | **موجود و قابل استفاده** | لازم نیست | `collectionId`, title, artist, feed URL, artwork, country |
| Podcast Index API | **نیازمند تنظیمات** | API Key + API Secret | ID، title، author، description، feed URL، website، image، language |
| RSS مستقیم | **موجود** | ندارد | Podcast/episode metadata |
| وب‌سایت ناشر | **پیاده‌سازی نشده** | وابسته به توسعه | فقط اگر HTML alternate feed داشته باشد، `resolveFeed` آن را پیدا می‌کند |
| Shenoto | **موجود؛ کاتالوگ عمومی + استخراج RSS** | برای کاتالوگ عمومی لازم نیست | صفحه اصلی، صفحه کانال، متادیتا و Feedهای عمومی قابل‌کشف |
| Dotcast | **موجود؛ صفحات عمومی پادکست + استخراج RSS** | برای صفحات عمومی لازم نیست | کاتالوگ عمومی dotcast.org، صفحات پادکست، metadata و لینک Feed قابل‌کشف |

#### Apple Podcasts Search API

- Provider: `apps/worker/src/discovery/providers/apple-podcasts.ts`
- Endpoint ثابت: `https://itunes.apple.com/search`
- درخواست: `term`, `media=podcast`, `entity=podcast`, `limit`, `offset`, و `country` اختیاری.
- Timeout در کد: `20_000` ms.
- API Key لازم نیست.
- کد هیچ Retry یا Rate-limit اختصاصی برای این Provider ندارد.
- مستندات رسمی: https://affiliate.itunes.apple.com/resources/documentation/itunes-store-web-service-search-api/

#### Podcast Index

- Provider: `apps/worker/src/discovery/providers/podcast-index.ts`
- Endpoint: `https://api.podcastindex.org/api/1.0/search/byterm`
- نیازمند `PODCAST_INDEX_API_KEY` و `PODCAST_INDEX_API_SECRET`.
- امضای `SHA1(apiKey + apiSecret + epoch)` و هدرهای `X-Auth-*`.
- در `.env.example` متغیرها خالی هستند و `PODCAST_INDEX_DISCOVERY_ENABLED=false`.
- مستندات رسمی: https://podcastindex-org.github.io/docs-api/

#### Shenoto (شنوتو)

- Provider: `apps/worker/src/discovery/providers/shenoto.ts`؛ نوع منبع دیتابیس: `SHENOTO`.
- کشف پیش‌فرض از کاتالوگ عمومی `https://shenoto.net/` انجام می‌شود؛ لینک‌های کانال با مسیر `/channel/podcast/` استخراج و صفحه هر کانال جداگانه خوانده می‌شود.
- داده‌های قابل‌استخراج از صفحه کانال: عنوان (Open Graph / H1 / title)، توضیحات، تصویر، canonical URL و نویسنده در صورت وجود.
- استخراج RSS از `link rel=alternate` با MIME مربوط به RSS/Atom/XML، URLهای Feed تعبیه‌شده، لینک‌های عمومی `.rss` و `.xml` و مسیر عمومی شنوتو به‌شکل `https://shenoto.net/feed/{slug}` انجام می‌شود.
- `resolveFeed` فعلی پروژه Feed را مستقل از Shenoto اعتبارسنجی می‌کند؛ صرف پیدا شدن URL به معنی معتبر بودن Feed نیست.
- اگر کانال پیدا شود ولی RSS عمومی معتبر پیدا نشود، Candidate با وضعیت `REVIEW` ذخیره می‌شود؛ نه `FAILED`، نه `APPROVED` و نه Import. اجرای بعدی منبع دوباره امکان کشف Feed را بررسی می‌کند.
- کانال‌های مشخص را می‌توان از تنظیمات JSON منبع با `channelUrls` وارد کرد. `catalogUrl` نیز برای تعیین صفحه کاتالوگ عمومی قابل تنظیم است. اگر RSS از پنل سازنده دریافت شده باشد، با `feedOverrides` و کلید slug یا شناسه کانال به Candidate متصل می‌شود؛ Feed همچنان باید توسط Resolver اعتبارسنجی شود.
- برای جستجوی کلمه‌ای با یک endpoint عمومیِ تأییدشده، `searchUrlTemplate` اختیاری است و باید `{query}` داشته باشد؛ `{page}` و `{limit}` نیز جایگزین می‌شوند. پروژه endpoint جستجوی اختصاصیِ رسمی و مستندشده‌ای را فرض نمی‌کند؛ بنابراین URL آن را حدس نمی‌زند.
- برای فعال/غیرفعال‌کردن Worker از `SHENOTO_DISCOVERY_ENABLED` استفاده کنید. منبع Shenoto پس از Seed به‌صورت پیش‌فرض فعال است، مگر اینکه این متغیر `false` باشد.
- از UI مرکز کشف، منبع `Shenoto` را `Run now` کنید. تنظیمات منبع در دکمه `Configure` به‌صورت JSON قابل تغییر است.
- توجه: راهنمای رسمی شنوتو اعلام می‌کند RSS کانال در پنل سازنده برای توزیع در برنامه‌های دیگر ارائه می‌شود؛ بنابراین وجود RSS عمومی برای همه کانال‌ها تضمین‌شده نیست. کانال‌هایی که Feed عمومی ندارند عمداً فقط به صف بررسی می‌روند.
- راهنمای رسمی: https://shenoto.net/page/faq



#### Dotcast (دات‌کست)

- Provider: `apps/worker/src/discovery/providers/dotcast.ts`؛ نوع منبع دیتابیس: `DOTCAST`.
- کاتالوگ‌های پیش‌فرض: `https://dotcast.org/` و `https://api.dotcast.org/`.
- Provider لینک صفحات پادکست را از صفحات کاتالوگ استخراج می‌کند و سپس صفحه هر پادکست را جداگانه می‌خواند.
- عنوان، توضیحات، تصویر، نویسنده، canonical URL و زبان از Open Graph و HTML استخراج می‌شوند.
- RSS/Atom از `link rel=alternate`، لینک دارای متن «فید»/RSS یا URLهای Feed تعبیه‌شده استخراج می‌شود؛ Feed از Resolver امن مشترک عبور می‌کند.
- صفحه پادکست بدون RSS معتبر Candidate باقی می‌ماند و در وضعیت `REVIEW` ثبت می‌شود؛ هیچ Feed بدون اعتبارسنجی وارد Import نمی‌شود.
- تنظیمات JSON منبع: `catalogUrls`، `podcastUrls`، `feedOverrides` و `searchUrlTemplate`.
- هیچ endpoint خصوصی یا حدسی برای API جستجوی Dotcast استفاده نشده است. در صورت وجود endpoint جستجوی رسمی و مستندشده، `searchUrlTemplate` باید با `{query}` پیکربندی شود.
- `DOTCAST_DISCOVERY_ENABLED=false` منبع را غیرفعال می‌کند؛ مقدار پیش‌فرض فعال است.
- **محدودیت پوشش:** بدون endpoint جستجوی مستند یا URLهای کاتالوگ/پادکست بیشتر، Provider فقط صفحات لینک‌شده از کاتالوگ‌های تنظیم‌شده را می‌یابد؛ پوشش همه پادکست‌های Dotcast تضمین‌شده نیست.
- مستندات عمومی: https://dotcast.org/podcasters/ و https://dotcast.org/podcasters/new/

نمونه پیکربندی منبع برای کانال‌های مشخص:

```json
{
  "terms": ["پادکست"],
  "limit": 50,
  "maxPages": 3,
  "channelUrls": ["https://shenoto.net/channel/podcast/CHANNEL-SLUG"],
  "feedOverrides": { "CHANNEL-SLUG": "https://feeds.example.org/show.xml" }
}
```

نمونه پیکربندی با endpoint جستجوی تأییدشده:

```json
{
  "terms": ["پادکست", "تاریخ", "علم"],
  "limit": 50,
  "maxPages": 3,
  "searchUrlTemplate": "https://PUBLIC-SEARCH-ENDPOINT.example/search?q={query}&page={page}&limit={limit}"
}
```

`PUBLIC-SEARCH-ENDPOINT.example` صرفاً placeholder مستندات است و endpoint واقعی شنوتو نیست.

#### RSS مستقیم

- `SEED_RSS` از `apps/worker/src/data/rss-sources.json` می‌خواند.
- `MANUAL` از URL واردشده در API می‌سازد.
- هیچ API Key لازم نیست.
- `resolveFeed` فقط HTTP(S)، Port 80/443، URL عمومی و Redirectهای validate را می‌پذیرد.

---

## Environment Variables

### فایل‌های واقعی

- `.env.example`: Template واقعی.
- `.env`: فایل محیطی فعلی Repository؛ در ممیزی، متغیرهای Discovery در آن وجود ندارند.
- `apps/api/prisma.config.ts`: root `.env` را بارگذاری می‌کند.
- `apps/api/src/main.ts`: root `.env` را بارگذاری می‌کند.
- `apps/worker/src/main.ts`: root `.env` را بارگذاری می‌کند.
- `apps/web/next.config.ts`: root `.env` را بارگذاری می‌کند.

### جدول متغیرهای جمع‌آوری

| Variable | کاربرد | محل استفاده | اجباری | مقدار نمونه غیرحساس |
|---|---|---|---|---|
| `DATABASE_URL` | اتصال PostgreSQL | API/Worker/Prisma | بله | `postgresql://audio:audio_dev_only@localhost:5432/castaminofen?schema=public` |
| `REDIS_URL` | اتصال BullMQ و API throttling | API/Worker | بله برای Worker | `redis://localhost:6390` |
| `PODCAST_DISCOVERY_ENABLED` | فعال‌کردن Worker Discovery | `apps/worker/src/main.ts` | خیر؛ fallback `true` | `true` |
| `PODCAST_DISCOVERY_FULL_INTERVAL_HOURS` | فاصله Full Discovery | Worker schedule | خیر؛ fallback `24` | `24` |
| `PODCAST_DISCOVERY_INCREMENTAL_INTERVAL_HOURS` | فاصله Incremental Discovery | Worker schedule | خیر؛ fallback `6` | `6` |
| `PODCAST_DISCOVERY_AUTO_APPROVE_THRESHOLD` | آستانه Auto Approval | Discovery pipeline | خیر؛ fallback `85` | `85` |
| `PODCAST_DISCOVERY_REVIEW_THRESHOLD` | آستانه Review | Discovery pipeline | خیر؛ fallback `60` | `60` |
| `PODCAST_DISCOVERY_MAX_CONCURRENCY` | concurrency Discovery Worker | Worker | خیر؛ fallback `3` | `3` |
| `PODCAST_DISCOVERY_MAX_PAGES` | تعداد صفحات Full Discovery | Pipeline | خیر؛ fallback `3` | `3` |
| `PODCAST_DISCOVERY_REQUEST_TIMEOUT_MS` | Timeout fetch RSS | Resolver/Importer | خیر؛ fallback 20s/25s | `20000` |
| `PODCAST_DISCOVERY_MAX_FEED_SIZE_BYTES` | حداکثر اندازه Feed | Resolver/Importer | خیر؛ fallback 20MB | `20971520` |
| `APPLE_PODCASTS_DISCOVERY_ENABLED` | فعال‌کردن Apple Provider | Worker/Seed script | خیر؛ fallback فعال | `true` |
| `PODCAST_INDEX_DISCOVERY_ENABLED` | فعال‌کردن Podcast Index | Worker/Seed script | خیر؛ fallback غیرفعال | `false` |
| `PODCAST_INDEX_API_KEY` | Credential Podcast Index | Worker | فقط وقتی Provider فعال است | خالی |
| `PODCAST_INDEX_API_SECRET` | Credential Podcast Index | Worker | فقط وقتی Provider فعال است | خالی |
| `SHENOTO_DISCOVERY_ENABLED` | فعال/غیرفعال‌کردن Shenoto Provider | Worker/Seed script | خیر؛ پیش‌فرض فعال | `true` |
| `SHENOTO_DISCOVERY_SEARCH_URL_TEMPLATE` | قالب endpoint جستجوی عمومیِ تأییدشده؛ باید `{query}` داشته باشد | Worker | خیر | خالی؛ کاتالوگ عمومی fallback است |
| `SHENOTO_DISCOVERY_CHANNEL_URLS` | فهرست URL کانال‌ها با جداکننده کاما | Seed script | خیر | خالی |
| `DOTCAST_DISCOVERY_ENABLED` | فعال/غیرفعال‌کردن Dotcast Provider | Worker/Seed script | خیر؛ پیش‌فرض فعال | `true` |
| `DOTCAST_DISCOVERY_CATALOG_URLS` | فهرست URLهای کاتالوگ Dotcast با کاما | Seed script | خیر؛ دو دامنه عمومی پیش‌فرض | `https://dotcast.org/,https://api.dotcast.org/` |
| `DOTCAST_DISCOVERY_PODCAST_URLS` | صفحات مستقیم پادکست برای کشف | Seed script | خیر | خالی |
| `DOTCAST_DISCOVERY_SEARCH_URL_TEMPLATE` | قالب جستجوی مستند؛ باید `{query}` داشته باشد | Worker/Seed script | خیر | خالی |

### متغیرهای عمومی لازم برای اجرای API/Web

| Variable | کاربرد | اجباری |
|---|---|---|
| `NODE_ENV` | `development`, `test` یا `production` | بله برای API |
| `API_PORT` | پورت API؛ fallback `4000` | خیر |
| `WEB_PORT` | پورت Web؛ در script فعلی Next از پورت ثابت 3000 استفاده می‌کند | خیر |
| `WEB_ORIGIN` | CORS و Cookie Origin | بله در Production |
| `NEXT_PUBLIC_API_BASE_URL` | API Base در Browser | بله برای Web غیرلوکال |
| `API_BASE_URL` | API Base در Server-side Web | خیر |
| `JWT_ACCESS_SECRET` | امضای JWT؛ حداقل 32 byte | بله |
| `IP_HASH_SECRET` | هش IP؛ در Production مستقل و حداقل 32 byte | بله در Production |
| `LOG_LEVEL` | سطح Pino | خیر؛ fallback `info` |
| `S3_*` | MinIO/S3 و API readiness | برای Production و health ready |

### قوانین Secret

- هیچ Secret واقعی در سند قرار نمی‌گیرد.
- API Key جعلی معتبر تلقی نمی‌شود.
- `PODCAST_INDEX_API_KEY` و `PODCAST_INDEX_API_SECRET` فقط از Environment خوانده می‌شوند.
- Shenoto برای مرور کاتالوگ عمومی به API Key نیاز ندارد؛ در صورت تنظیم `searchUrlTemplate` فقط endpoint عمومیِ تأییدشده و بدون token/secret استفاده شود.
- API `assertNoSecrets` هر configuration شامل کلیدهایی مانند `apiKey`, `secret`, `password`, `token` را رد می‌کند.
- برای Production از Secret Manager استفاده کنید.

### نمونه `.env` برای Local

```dotenv
NODE_ENV=development
WEB_PORT=3000
API_PORT=4000
WEB_ORIGIN=http://localhost:3000,http://localhost:4000
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1
API_BASE_URL=http://localhost:4000/api/v1
DATABASE_URL=postgresql://audio:audio_dev_only@localhost:5432/castaminofen?schema=public
REDIS_URL=redis://localhost:6390
JWT_ACCESS_SECRET=development-only-change-this-secret-before-deploying-castaminofen-2026
IP_HASH_SECRET=development-only-change-this-ip-hash-secret-before-deploying-2026
LOG_LEVEL=info

PODCAST_DISCOVERY_ENABLED=true
PODCAST_DISCOVERY_FULL_INTERVAL_HOURS=24
PODCAST_DISCOVERY_INCREMENTAL_INTERVAL_HOURS=6
PODCAST_DISCOVERY_AUTO_APPROVE_THRESHOLD=85
PODCAST_DISCOVERY_REVIEW_THRESHOLD=60
PODCAST_DISCOVERY_MAX_CONCURRENCY=3
PODCAST_DISCOVERY_MAX_PAGES=3
PODCAST_DISCOVERY_REQUEST_TIMEOUT_MS=20000
PODCAST_DISCOVERY_MAX_FEED_SIZE_BYTES=20971520
APPLE_PODCASTS_DISCOVERY_ENABLED=true
PODCAST_INDEX_DISCOVERY_ENABLED=false
PODCAST_INDEX_API_KEY=
PODCAST_INDEX_API_SECRET=
SHENOTO_DISCOVERY_ENABLED=true
SHENOTO_DISCOVERY_SEARCH_URL_TEMPLATE=
SHENOTO_DISCOVERY_CHANNEL_URLS=
DOTCAST_DISCOVERY_ENABLED=true
DOTCAST_DISCOVERY_CATALOG_URLS=https://dotcast.org/,https://api.dotcast.org/
DOTCAST_DISCOVERY_PODCAST_URLS=
DOTCAST_DISCOVERY_SEARCH_URL_TEMPLATE=
```

---

## راه‌اندازی پروژه از صفر

### 1. نصب ابزارها

```bash
git --version
node --version
corepack enable
corepack prepare pnpm@10.32.1 --activate
pnpm --version
docker --version
docker compose version
```

خروجی مورد انتظار: Node `>=22.12`، pnpm `10.32.1`، Docker و Compose قابل اجرا.

### 2. Clone و نصب

```bash
git clone https://github.com/MiadSharabiani/Castaminofen.git
cd Castaminofen
pnpm install --frozen-lockfile
```

اگر `pnpm install --frozen-lockfile` به دلیل lockfile نامعتبر شکست خورد، از `pnpm install` استفاده نکنید؛ ابتدا تفاوت lockfile را بررسی کنید.

### 3. ساخت `.env`

```bash
test -f .env || cp .env.example .env
```

این دستور `.env` موجود را بازنویسی نمی‌کند.

### 4. راه‌اندازی زیرساخت

```bash
pnpm infra:up
docker compose ps
docker compose exec postgres pg_isready -U audio -d castaminofen
docker compose exec redis redis-cli ping
curl -I http://localhost:9000/minio/health/live
```

خروجی مورد انتظار:

- PostgreSQL: `accepting connections`
- Redis: `PONG`
- MinIO: HTTP `200`

### 5. Prisma Generate و Migration

```bash
pnpm db:generate
pnpm db:deploy
pnpm db:status
```

- `db:deploy` برای اعمال Migrationهای committed مناسب است.
- `db:migrate` برای توسعه schema و ایجاد Migration جدید است؛ در این مأموریت استفاده نمی‌شود.
- `db:status` باید بدون Migration pending باشد.

### 6. Seed منابع Discovery

```bash
pnpm --filter @castaminofen/api discovery:seed
```

این اسکریپت:

- `apple-podcasts` را upsert می‌کند؛ فعال است مگر `APPLE_PODCASTS_DISCOVERY_ENABLED=false`.
- `podcast-index` را upsert می‌کند؛ غیرفعال است مگر `PODCAST_INDEX_DISCOVERY_ENABLED=true`.
- `seed-rss` را از `apps/worker/src/data/rss-sources.json` upsert می‌کند.

تأیید:

```bash
docker compose exec postgres psql -U audio -d castaminofen -c \
  'SELECT key, "providerType", enabled FROM discovery_sources ORDER BY key;'
```

### 7. ایجاد Super Admin

```bash
pnpm admin:bootstrap
```

این دستور یک حساب اولیه را ایجاد می‌کند. اگر `NODE_ENV=production` باشد، `SUPER_ADMIN_PASSWORD` لازم است. برای local از `.env.example` استفاده کنید اما Secret نمونه را در Production استفاده نکنید.

### 8. اجرا

روش اصلی:

```bash
pnpm dev
```

این دستور `turbo dev` را اجرا می‌کند و API، Worker و Web را می‌سازد/اجرا می‌کند. برای مشاهده لاگ جداگانه:

```bash
pnpm --filter @castaminofen/api dev
pnpm --filter @castaminofen/worker dev
pnpm --filter @castaminofen/web dev
```

### 9. بررسی سلامت

```bash
curl -s http://localhost:4000/api/v1/health/live
curl -s http://localhost:4000/api/v1/health/ready
curl -s http://localhost:4000/api/v1/catalog/podcasts
curl -I http://localhost:3000/fa
```

- `health/live` باید `{status:"ok"}` برگرداند.
- `health/ready` باید PostgreSQL، Redis و object storage را بررسی کند.
- Catalog باید پاسخ JSON داشته باشد.
- Web باید HTTP 200 یا Redirect معتبر بدهد.

---

## چگونه پادکست‌های فارسی را پیدا و وارد Castaminofen کنیم؟

### 7.1 منابع کشف

#### Apple Podcasts

- **وضعیت:** موجود و قابل استفاده.
- **API Key:** ندارد.
- **داده:** collection ID، title، artist، feed URL، artwork، external URL.
- **محدودیت:** Provider فقط Search API را پیاده می‌کند؛ Pagination با offset و limit دارد؛ هیچ صفحه‌بندی اضافی ندارد.
- **تست:** از UI منابع، `Run now` را برای `apple-podcasts` اجرا کنید.

#### Podcast Index

- **وضعیت:** نیازمند تنظیمات.
- **API Key:** بله؛ `PODCAST_INDEX_API_KEY` و `PODCAST_INDEX_API_SECRET`.
- **داده:** ID، title، author، description، feed URL، website، image، language.
- **محدودیت:** کد `PODCAST_INDEX_DISCOVERY_ENABLED=true` را می‌خواهد؛ هیچ `nextPage` نمی‌سازد، بنابراین فقط اولین صفحه جستجو پردازش می‌شود.
- **تست:** ابتدا Credential را تنظیم کنید، سپس Source را فعال و `Run now` کنید.

#### Seed RSS

- **وضعیت:** موجود و قابل استفاده.
- **API Key:** ندارد.
- **داده:** URLهای `apps/worker/src/data/rss-sources.json`.
- **تعداد:** 16 URL فعال در فایل.
- **محدودیت:** source configuration `feeds` از DB خوانده می‌شود؛ اگر خالی باشد، Worker از JSON fallback استفاده می‌کند.
- **تست:** `seed-rss` را `Run now` کنید.

#### Manual Submission

- **وضعیت:** موجود.
- **ورودی:** `feedUrl`, `websiteUrl` یا `externalUrl`.
- **کاربرد:** یک source `MANUAL` با key `manual-discovery` ایجاد و Job اجرا می‌کند.
- **محدودیت:** URL باید HTTP(S) باشد؛ ورودی فقط URL است و title/author را مستقیماً نمی‌پذیرد.

#### منابع آینده

- Provider عمومی برای هر وب‌سایت ناشر هنوز وجود ندارد؛ Shenoto و Dotcast به‌عنوان Providerهای اختصاصی مستقل اضافه شده‌اند.
- اگر HTML یک `<link rel="alternate" type="...rss...">` داشته باشد، `resolveFeed` آن را پیدا می‌کند؛ این یک قابلیت Feed discovery است، نه یک Provider کامل برای وب‌سایت ناشر.

### 7.2 شناسایی و اعتبارسنجی RSS

- **RSS URL:** آدرس XML یا HTMLی است که Feed پادکست را نشان می‌دهد.
- **RSS 2.0:** در `parseFeedDocument` و `feed-processor` پشتیبانی می‌شود.
- **Atom:** پشتیبانی می‌شود.
- **RSS 1.0/RDF:** شکل `rdf:RDF` پشتیبانی می‌شود.
- `resolveFeed` ابتدا URL را با `validatePublicHttpUrl` بررسی می‌کند.
- `safeHttpFetch` هر Redirect را دوباره validate می‌کند، DNS را resolve می‌کند، IP خصوصی را رد می‌کند و DNS address را برای درخواست پین می‌کند.
- اندازه پاسخ حداکثر 20MB است مگر Environment دیگری تنظیم شود.
- Timeout پیش‌فرض Resolver 20s و Importer 25s است.
- HTML اگر Feed نبود، alternate `<link>`ها بررسی می‌شوند.
- Feed معتبر باید title و حداقل یک Episode valid داشته باشد.
- `normalizeFeedUrl` tracking parameters را حذف، hostname را lowercase و trailing slash را حذف می‌کند.
- Deduplication URL با `canonicalUrl` در `podcast_feeds` و `canonicalFeedUrl` در Candidate انجام می‌شود.

**Feed خراب:** HTTP غیر 2xx، XML malformed، missing channel/title، missing episode guid یا response غیر XML به `FAILED` یا خطای Job می‌رسد.

### 7.3 تشخیص فارسی بودن

سیستم از `apps/worker/src/discovery/classification.ts` استفاده می‌کند.

#### وزن‌ها

| سیگنال | وزن |
|---|---:|
| RSS language `fa` یا `fa-*` | 40 |
| Persian title با token و character خاص | 15 |
| Persian description | 15 |
| Persian episode samples | 20 |
| Persian script + character خاص | 10 |

کاراکترهای خاص فارسی: `پ`, `چ`, `ژ`, `گ`, `ک`.

Normalization:

- تبدیل NFKC
- حذف نیم‌فاصله و حروف شکلی
- تبدیل `ي` به `ی`، `ك` به `ک`، `ۀ`/`ة` به `ه`
- حذف HTML tags

#### آستانه‌های واقعی

- `autoApproveThreshold`: fallback `85`
- `reviewThreshold`: fallback `60`
- `uncertainThreshold`: ثابت `30`

نتیجه:

- score >= 85: `DEFINITE_PERSIAN` و `APPROVED`
- score >= 60: `LIKELY_PERSIAN` و `REVIEW`
- score >= 30: `UNCERTAIN`
- score < 30 و language صریح غیرفارسی: `NON_PERSIAN`
- بقیه: `LIKELY_NON_PERSIAN`

در pipeline، `REJECTED` برای هر score زیر review threshold است، مگر Duplicate confidence >=90.

#### مثال‌ها

- **Auto Approved:** RSS language `fa` + title فارسی با `پ/چ/ژ/گ/ک` + description و Episode فارسی: score معمولاً >=85.
- **Needs Review:** RSS language `und` و title/description فارسی اما Episode samples کم: score 60 تا 84.
- **Rejected:** title انگلیسی، description انگلیسی و language `en`: score صفر و `NON_PERSIAN`.
- **Mixed content:** عنوان انگلیسی به تنهایی دلیل حذف نیست؛ اگر description یا Episode فارسی باشد، امتیاز گرفته می‌شود.
- **مبهم:** score 60 تا 84 وارد Review می‌شود؛ امتیاز زیر 60 رد می‌شود.

**Gap مهم:** اگر RSS language `fa` باشد ولی متن فقط عربی باشد، classifier از `additionalEvidence` و character خاص استفاده می‌کند و `classification.spec.ts` پیش‌بینی می‌کند که Arabic-only با `fa` خودکار تأیید نشود.

### 7.4 جلوگیری از تکرار

سیستم از این معیارها استفاده می‌کند:

| معیار | confidence |
|---|---:|
| canonical feed یکسان | 95 |
| platform external ID یکسان | 95 |
| title + author مشابه | 82 |
| website یکسان + title مشابه | 78 |
| title بسیار مشابه | 55 |

فقط confidence >=90 در pipeline به `DUPLICATE` تبدیل می‌شود. Confidence 82 یا 78 به Duplicate status نمی‌رود و ممکن است Auto Approved یا Review شود. این یک **Gap محصولی** است؛ برای تصمیم ایمن، باید آن را با طراحی جدید بررسی کرد.

### 7.5 Auto Approval و تصمیم مدیر

- **Auto Approved:** score >=85 و duplicate confidence <90.
- **Review:** score >=60 و <85.
- **Rejected:** score <60 و duplicate confidence <90.
- **Duplicate:** duplicate confidence >=90.
- **Failed:** خطای Resolver/DB/Provider.

مدیر در پنل:

- `Approve`: candidate را `APPROVED` می‌کند و Job `rss-import` اضافه می‌کند.
- `Reject`: candidate را `REJECTED` می‌کند.
- `Mark separate`: duplicate را به `DISCOVERED` برمی‌گرداند.
- `Merge`: source candidate را به Podcast مقصد ادغام می‌کند.

API `reclassify` وجود دارد و Candidate را به `REVIEW` می‌برد؛ UI آن را ندارد.

**Auto Approval امنیت را دور نمی‌زند:** URL validation، SSRF protection، duplicate detection، feed validation و حقوق محتوا همچنان اعمال می‌شوند.

---

## درون‌ریزی Episodeها و Metadata

### Podcast

| فیلد | منبع | اجباری | مدل | نبودن مقدار |
|---|---|---|---|---|
| title | RSS channel title | بله در Feed | `Podcast.title` | fallback hostname |
| description | description/subtitle | خیر | `Podcast.description` | `NULL` یا حفظ مقدار قبلی |
| language | channel language یا Persian script fallback | خیر | `Podcast.language` | `und` یا `fa` |
| author | `itunes:author`/author | خیر | `Podcast.author` | حفظ یا NULL |
| website | channel link | خیر | `Podcast.websiteUrl` | حفظ یا NULL |
| cover | `itunes:image`/image/logo/icon | خیر | `Podcast.coverImageUrl` | حفظ یا NULL |
| explicit | `itunes:explicit` | خیر | `Podcast.isExplicit` | false |
| status | Importer | — | `PUBLISHED` | — |
| visibility | Importer | — | `PUBLIC` | — |

### Episode

| فیلد | منبع | اجباری | مدل | وضعیت |
|---|---|---|---|---|
| guid | `guid`/`id`/audio URL/link | بله برای import | `Episode.guid` | fallback audio URL/link |
| title | item title | خیر | `Episode.title` | `Untitled episode` |
| description | `content:encoded`/description/summary/content | خیر | `Episode.description` | NULL |
| audioUrl | enclosure URL یا Atom enclosure | خیر | `Episode.audioUrl` | URL ذخیره می‌شود؛ فایل دانلود نمی‌شود |
| audioMimeType | enclosure `type` | خیر | `Episode.audioMimeType` | NULL |
| audioFileSize | enclosure `length` | خیر | `Episode.audioFileSize` | فقط عدد صحیح |
| publishedAt | pubDate/published/updated/dc:date | خیر | `Episode.publishedAt` | NULL |
| durationSeconds | `itunes:duration`/duration | خیر | `Episode.durationSeconds` | seconds یا HH:MM:SS |
| imageUrl | item image یا Podcast image | خیر | `Episode.imageUrl` | NULL |
| explicit | `itunes:explicit` | خیر | `Episode.isExplicit` | false |
| episodeNumber | — | — | `Episode.episodeNumber` | **در Importer فعلی استخراج نمی‌شود** |
| seasonNumber | — | — | `Episode.seasonNumber` | **استخراج نمی‌شود** |
| author | — | — | `Episode.author` | **استخراج نمی‌شود** |
| episodeType | — | — | `Episode.episodeType` | fallback `FULL` |
| subtitle | — | — | `Episode.subtitle` | **استخراج نمی‌شود** |

**محدودیت Metadata Only:** هیچ `curl`, `fetch` یا `download` برای audio enclosure وجود ندارد؛ فقط URL و Metadata ذخیره می‌شود. `RSS Publisher` نیز فایل را Rehost نمی‌کند و فقط URL منبع را در RSS خروجی می‌نویسد.

---

## Workerها و Queueها

| Queue | وظیفه | Processor | Trigger | Retry | وضعیت |
|---|---|---|---|---|---|
| `podcast-discovery` | Discovery، classification، duplicate، enqueue RSS | `processDiscoveryRun` | API، full repeat، incremental repeat | 5 attempts؛ exponential 60s | موجود |
| `rss-import` | Podcast/feed/episode sync | `processFeed` | Discovery approved، API approve، Worker startup، `rss:enqueue` | 5 attempts؛ exponential 30s | موجود |
| `audio-waveform` | تولید waveform | `processEpisodeWaveform` | Pending DB query هر 5 دقیقه | 4 attempts؛ exponential 60s | موجود |
| `scheduled-publishing` | انتشار Episodeهای scheduled | `processScheduledEpisodes` | repeat every 30s | 5 attempts؛ exponential 30s | موجود |
| `notifications` | Notification outbox | `notifications/main.ts` | جداگانه | در کد | موجود ولی مربوط به جمع‌آوری نیست |

### Queue و Worker

- Queue در `apps/worker/src/main.ts` ساخته می‌شود.
- API `DiscoveryService` Queueهای `podcast-discovery` و `rss-import` را می‌سازد.
- `rss:enqueue` فقط Queue `rss-import` را می‌سازد.
- `Worker` با `connection` مشترک Redis اجرا می‌شود.
- `rss-import` concurrency `3`، limiter `10` Job در دقیقه.
- `audio-waveform` concurrency `2`، limiter `4` Job در دقیقه.
- `scheduled-publishing` concurrency `1`.
- Discovery concurrency از `PODCAST_DISCOVERY_MAX_CONCURRENCY`؛ fallback `3`؛ limiter `10` در دقیقه.
- `removeOnFail` برای rss/discovery/scheduled `1000` است؛ waveform `removeOnFail:true` است.

### Restart و Graceful Shutdown

- SIGINT/SIGTERM Workerها، Queueها، PostgreSQL pool و Redis را می‌بندد.
- BullMQ Repeatable Jobs پس از Restart دوباره ثبت می‌شوند.
- Stable Job IDها جلوی تکرار بسیاری از Jobها را می‌گیرند.
- `rss-import` `jobId` از hash canonical feed ساخته می‌شود.
- Discovery schedule `jobId` ثابت دارد.

### مشاهده Failed Jobs

پروژه UI برای Failed Jobs ندارد. از Redis استفاده کنید:

```bash
docker compose exec redis redis-cli --scan --pattern 'bull:rss-import:*'
docker compose exec redis redis-cli --scan --pattern 'bull:podcast-discovery:*'
```

برای مشاهده یک key:

```bash
docker compose exec redis redis-cli HGETALL 'bull:rss-import:<job-id>'
```

---

## اجرای دستی و خودکار

### اجرای دستی

#### Discovery یک Source

از پنل:

1. `/fa/admin` را باز کنید.
2. به بخش `Discovery` بروید.
3. تب `Sources`.
4. `Run now` را برای Source انتخاب کنید.

API:

```bash
POST /api/v1/discovery/sources/:id/run
```

نیازمند Bearer Access Token و نقش `SUPER_ADMIN` یا `PLATFORM_ADMIN`.

#### اجرای Full Discovery

```bash
POST /api/v1/discovery/run
```

Body اختیاری:

```json
{"sourceId":"<source-id>"}
```

#### Manual URL

```bash
POST /api/v1/discovery/manual
```

```json
{"feedUrl":"https://example.org/feed.xml"}
```

#### Sync یک Feed

```bash
POST /api/v1/discovery/feeds/:id/sync
```

این Endpoint Job `rss-import` اضافه می‌کند.

### اجرای خودکار

- Full Discovery: هر `PODCAST_DISCOVERY_FULL_INTERVAL_HOURS`؛ fallback 24h.
- Incremental Discovery: هر `PODCAST_DISCOVERY_INCREMENTAL_INTERVAL_HOURS`؛ fallback 6h.
- RSS scheduled sync: هر 6h برای هر feed فعال در JSON.
- Scheduled publishing poll: هر 30s.
- Worker خاموش باشد: Job در Redis باقی می‌ماند؛ پس از Restart Worker آن را پردازش می‌کند.
- `PODCAST_DISCOVERY_ENABLED=false`: Discovery Worker و scheduleها ایجاد نمی‌شوند؛ RSS Worker همچنان کار می‌کند.
- برای تغییر زمان، Environment را تغییر دهید و Worker را Restart کنید.

---

## آموزش پنل مدیریت

پنل در `apps/web/src/app/[locale]/admin/page.tsx` و `apps/web/src/components/admin-console.tsx` قرار دارد. بخش Discovery فقط برای نقش‌های elevated قابل دسترسی است.

### Dashboard

- `totalDiscovered`
- `confirmedPersian`: Approved + Imported
- `importedPodcasts`
- `pendingReviews`
- `rejectedCandidates`
- `duplicateCandidates`
- `failedFeeds`
- `enabledSources`
- recent discovery runs
- source performance

این شاخص‌ها از API Discovery می‌آیند. `failedFeeds` تعداد `FeedSyncRun` با status `FAILED` است.

### Sources

- Manual URL
- Run now
- Enable/Disable
- JSON configuration
- History

UI ایجاد Source جدید ندارد. API `POST /discovery/sources` وجود دارد.

### Candidates

- جستجو
- status filter
- classification filter
- pagination
- جزئیات JSON

### Review Queue

- Candidateهای `REVIEW`
- Approve
- Reject
- جزئیات

دلیل تصمیم در UI درخواست نمی‌شود؛ API reason می‌پذیرد.

### Duplicate Manager

- Candidateهای `DUPLICATE` یا `duplicateOfId`
- Mark separate
- Merge با `targetPodcastId`

UI مقایسه دو طرفه ندارد. قبل از Merge حتماً target Podcast را در دیتابیس/پنل بررسی کنید.

### Sync History

تب فعلی UI با `GET /discovery/runs` داده می‌گیرد؛ بنابراین «Discovery runs» را نشان می‌دهد، نه `FeedSyncRun`. برای تاریخچه Feed واقعی، تب `Feed Health` و `syncRuns` را بررسی کنید.

### Feed Health

- URL feed
- HTTP status
- last error
- Sync now

UI `enabled`, `nextFetchAt` و تعداد episodeهای sync را به صورت مستقل نمایش نمی‌دهد.

### Analytics

- Language distribution
- Source performance
- Discovery run trend

تحلیل رشد Catalog در این UI به صورت Dedicated chart وجود ندارد.

---

## امنیت، محدودیت‌ها و حقوق محتوا

### SSRF و URL

- فقط HTTP/HTTPS.
- URL credential (`user:pass`) رد می‌شود.
- Port فقط 80/443.
- `localhost`, `.localhost`, `.local`, `.internal` و metadata hostnames رد می‌شوند.
- IPv4/IPv6 private، loopback، link-local، reserved، multicast و cloud metadata رد می‌شوند.
- هر Redirect validate می‌شود.
- DNS resolve شده برای request pin می‌شود.

### Timeout و اندازه

- Timeout و response size در Environment قابل تنظیم‌اند.
- اندازه Feed پیش‌فرض 20MB است.
- `safeHttpFetch` پاسخ را stream می‌کند.

### XML و HTML

- `fast-xml-parser` برای RSS/Atom/RDF استفاده می‌شود.
- `cleanHtml` script/style و tags را حذف می‌کند.
- هیچ سیاست DTD/XXE اختصاصی در کد دیده نشد؛ برای Production باید این موضوع با تست امنیتی جداگانه بررسی شود.

### Rate Limit

- API global throttler: 100 request در 60s با Redis.
- Discovery Worker limiter: 10 Job در دقیقه.
- Provider-specific rate limit یا quota handling وجود ندارد.

### Secret و API Key

- Credentialهای Podcast Index فقط Environment هستند.
- API configuration secret را رد می‌کند.
- لاگ‌ها Secret را چاپ نمی‌کنند؛ API Pino هدر Authorization/Cookie و فیلدهای حساس را redact می‌کند.

### حقوق محتوا

RSS عمومی بودن به معنی آزاد بودن Copyright نیست. قبل از انتشار یا استفاده تجاری:

- سیاست Publisher را بررسی کنید.
- Attribution و Copyright را حفظ کنید.
- اطلاعات ناشر، لینک و Copyright را حذف نکنید.
- محدودیت‌های API و Terms of Service را رعایت کنید.
- فایل صوتی دانلود یا Rehost نمی‌شود.

---

## مانیتورینگ و عیب‌یابی

### 1. هیچ پادکستی کشف نمی‌شود

- **نشانه:** Candidate count صفر.
- **علت:** Source غیرفعال، Apple disabled، Podcast Index credential ندار، Worker خاموش.
- **فایل‌ها:** `pipeline.ts`, `main.ts`, `seed-discovery-sources.ts`.
- **دستور:** `docker compose exec redis redis-cli ping` و `pnpm --filter @castaminofen/worker dev`.
- **راه‌حل:** Source را فعال، `PODCAST_DISCOVERY_ENABLED=true` و Provider را تنظیم کنید.
- **تأیید:** `GET /discovery/runs` و جدول `discovery_runs`.

### 2. Provider API خطا می‌دهد

- **نشانه:** `DiscoverySourceRun` FAILED.
- **علت:** HTTP 4xx/5xx، API Key نامعتبر، Timeout.
- **فایل‌ها:** `apple-podcasts.ts`, `podcast-index.ts`.
- **دستور:** لاگ Worker را بررسی کنید.
- **راه‌حل:** Credential و شبکه را بررسی؛ برای Podcast Index `PODCAST_INDEX_DISCOVERY_ENABLED=true`.
- **تأیید:** `source.lastError` و `discovery_source_runs.errorMessage`.

### 3. RSS URL پیدا نمی‌شود

- **نشانه:** Candidate FAILED یا `No valid podcast feed`.
- **علت:** URL صفحه HTML بدون alternate link یا Feed نامعتبر.
- **فایل‌ها:** `rss-resolver.ts`.
- **دستور:** URL را در Browser یا `curl -I` بررسی کنید.
- **راه‌حل:** URL مستقیم RSS را در Manual submission وارد کنید.
- **تأیید:** Candidate status و `lastError`.

### 4. Feed معتبر نیست

- **نشانه:** `Response is not a valid podcast RSS/Atom document`.
- **علت:** XML malformed، missing title، missing items.
- **فایل‌ها:** `rss-resolver.ts`, `feed-processor.ts`.
- **راه‌حل:** XML را با Parser معتبر بررسی و URL را اصلاح کنید.
- **تأیید:** `resolveFeed` یا `processFeed` موفق.

### 5. Worker اجرا نمی‌شود

- **نشانه:** startup failed.
- **علت:** DATABASE_URL یا Redis نامعتبر، ffmpeg missing.
- **دستور:** `pnpm --filter @castaminofen/worker dev`.
- **راه‌حل:** Database/Redis را بررسی؛ ffmpeg فقط برای waveform لازم است و Worker باقی می‌ماند.
- **تأیید:** لاگ `service:"worker"` و Redis ping.

### 6. Redis در دسترس نیست

- **نشانه:** connection refused / Worker startup fail.
- **دستور:** `docker compose exec redis redis-cli ping`.
- **راه‌حل:** `pnpm infra:up` و `REDIS_URL=redis://localhost:6390`.
- **تأیید:** PONG و Worker ready log.

### 7. PostgreSQL در دسترس نیست

- **نشانه:** connection refused.
- **دستور:** `docker compose exec postgres pg_isready -U audio -d castaminofen`.
- **راه‌حل:** Compose را شروع و DATABASE_URL را بررسی کنید.
- **تأیید:** `accepting connections`.

### 8. Job در صف باقی می‌ماند

- **نشانه:** Queue length یا status Queued.
- **علت:** Worker خاموش، concurrency یا خطای پردازش.
- **دستور:** Redis scan و Worker logs.
- **راه‌حل:** Worker را اجرا/Restart و Failed Job را بررسی کنید.
- **تأیید:** Job complete یا FeedSyncRun.

### 9. Candidateها تکراری هستند

- **نشانه:** Duplicate count بالا.
- **علت:** canonical URL یا external ID متفاوت.
- **فایل‌ها:** `duplicate-detection.ts`.
- **راه‌حل:** URL canonical را normalize و source identity را بررسی کنید.
- **تأیید:** `duplicateOfId` و `podcast_source_identities`.

### 10. پادکست فارسی اشتباه رد می‌شود

- **نشانه:** status REJECTED با score پایین.
- **علت:** language `und`، title انگلیسی، episode samples کم.
- **فایل‌ها:** `classification.ts`.
- **راه‌حل:** Candidate را reclassify و به Review برگردانید.
- **تأیید:** `podcast_language_assessments` و status REVIEW.

### 11. پادکست غیرفارسی اشتباه تأیید می‌شود

- **نشانه:** `APPROVED` با score بالا.
- **علت:** language `fa` اشتباه یا Persian character در متن انگلیسی.
- **راه‌حل:** threshold را بالا ببرید، reclassify و reject.
- **تأیید:** evidence و classification.

### 12. Episode وارد نمی‌شود

- **نشانه:** Podcast ایجاد شده، episodesSeen صفر.
- **علت:** item guid خالی یا XML shape ناشناخته.
- **فایل‌ها:** `feed-processor.ts`.
- **راه‌حل:** Feed XML را بررسی و guid را اضافه/اصلاح کنید.
- **تأیید:** `episodesSeen`, `episodesAdded`, `FeedSyncRun`.

### 13. Metadata ناقص است

- **نشانه:** author/image/duration missing.
- **علت:** Feed field absent یا namespace unsupported.
- **راه‌حل:** source XML را بررسی؛ fieldهای غیرپشتیبانی‌شده را در roadmap ثبت کنید.
- **تأیید:** DB row و FeedSyncRun.

### 14. RSS تغییر کرده است

- **نشانه:** ETag/Last-Modified تغییر.
- **راه‌حل:** sync را اجرا و FeedSyncRun را بررسی کنید.
- **تأیید:** episodesUpdated و `lastFetchedAt`.

### 15. Feed از دسترس خارج شده است

- **نشانه:** HTTP error / lastError.
- **راه‌حل:** URL و DNS را بررسی، Retry را منتظر بمانید.
- **تأیید:** `nextFetchAt`, `lastHttpStatus`, `lastError`.

### 16. Scheduler اجرا نمی‌شود

- **نشانه:** repeat job missing.
- **علت:** `PODCAST_DISCOVERY_ENABLED=false` یا Worker خاموش.
- **راه‌حل:** Environment را صحیح و Worker را Restart کنید.
- **تأیید:** BullMQ repeat keys و discovery_runs.

### 17. پنل اطلاعات جدید نشان نمی‌دهد

- **نشانه:** stale UI.
- **علت:** Access Token/role، API error، browser cache.
- **دستور:** API endpoint را با Bearer token بررسی کنید.
- **راه‌حل:** login، role و `NEXT_PUBLIC_API_BASE_URL`.
- **تأیید:** network response و `authenticatedRequest`.

### 18. Import چند بار تکرار می‌شود

- **نشانه:** duplicate job یا episode update count بالا.
- **علت:** stable job ID collision یا canonical URL متفاوت.
- **راه‌حل:** `canonicalUrl` و `rss-<hash>` را بررسی؛ `ON CONFLICT` و `(podcastId,guid)` را تأیید کنید.
- **تأیید:** `FeedSyncRun` و episode count.

---

## سناریوی کامل از صفر تا اولین پادکست

### مرحله 1: آماده‌سازی

```bash
git clone https://github.com/MiadSharabiani/Castaminofen.git
cd Castaminofen
test -f .env || cp .env.example .env
pnpm install --frozen-lockfile
```

تأیید: `pnpm --version` و `node --version`.

### مرحله 2: زیرساخت

```bash
pnpm infra:up
docker compose exec postgres pg_isready -U audio -d castaminofen
docker compose exec redis redis-cli ping
```

### مرحله 3: Migration و Seed

```bash
pnpm db:generate
pnpm db:deploy
pnpm --filter @castaminofen/api discovery:seed
pnpm admin:bootstrap
```

تأیید:

```bash
docker compose exec postgres psql -U audio -d castaminofen -c \
  'SELECT key, enabled FROM discovery_sources ORDER BY key;'
```

### مرحله 4: اجرا

```bash
pnpm dev
```

تأیید:

```bash
curl -s http://localhost:4000/api/v1/health/live
curl -s http://localhost:4000/api/v1/health/ready
curl -I http://localhost:3000/fa
```

### مرحله 5: ورود پنل

1. `/fa/login` را باز کنید.
2. با حساب `SUPER_ADMIN` وارد شوید.
3. `/fa/admin` را باز کنید.
4. بخش `Discovery` را انتخاب کنید.

### مرحله 6: اجرای Discovery

1. تب `Sources`.
2. `seed-rss` یا `apple-podcasts` را انتخاب کنید.
3. `Run now`.

تأیید: تب `Runs` یا `GET /discovery/runs`.

### مرحله 7: بررسی Candidate

1. تب `Candidates`.
2. Candidate را با title/author/feed پیدا کنید.
3. `Details` را باز کنید.

تأیید: `languageClassification`, `languageScore`, `feedUrl`, `canonicalFeedUrl`.

### مرحله 8: تصمیم

- اگر score >=85 و feed valid: وضعیت `APPROVED` و RSS Job اضافه می‌شود.
- اگر score 60 تا 84: `REVIEW`؛ از تب Review approve/reject کنید.
- اگر غیرفارسی: `REJECTED`.
- اگر duplicate: `DUPLICATE`.

### مرحله 9: بررسی DB

```bash
docker compose exec postgres psql -U audio -d castaminofen -c \
  'SELECT id,title,status,"languageScore","languageClassification","canonicalFeedUrl" FROM discovered_podcasts ORDER BY "createdAt" DESC LIMIT 10;'
```

### مرحله 10: بررسی Podcast/Episode

```bash
docker compose exec postgres psql -U audio -d castaminofen -c \
  'SELECT id,title,language,status,visibility,"totalEpisodes" FROM podcasts ORDER BY "createdAt" DESC LIMIT 10;'

docker compose exec postgres psql -U audio -d castaminofen -c \
  'SELECT "podcastId",guid,title,"audioUrl","audioMimeType","audioFileSize" FROM episodes ORDER BY "createdAt" DESC LIMIT 10;'
```

### مرحله 11: Catalog و RSS Publisher

```bash
curl -s http://localhost:4000/api/v1/catalog/podcasts
curl -s http://localhost:4000/api/v1/feeds/<podcast-slug>.xml
```

تأیید:

- Podcast در Catalog ظاهر شود.
- RSS XML برای Podcast `PUBLISHED` و `PUBLIC` تولید شود.
- `audioUrl` در RSS همان URL منبع باشد.

### مرحله 12: Sync مجدد

از Feed Health، `Sync` را اجرا کنید یا:

```bash
POST /api/v1/discovery/feeds/:id/sync
```

تأیید: `FeedSyncRun` با status `SUCCEEDED` و `episodesUpdated` یا `episodesAdded`.

---

## چک‌لیست‌های عملیاتی

### قبل از اولین اجرا

- [ ] Node.js و pnpm نصب شده‌اند.
- [ ] Docker Compose آماده است.
- [ ] `.env` از Template ساخته شده است.
- [ ] PostgreSQL آماده است.
- [ ] Redis آماده است.
- [ ] MinIO آماده است.
- [ ] Migrationها با `db:deploy` اعمال شده‌اند.
- [ ] `discovery:seed` اجرا شده است.
- [ ] API اجرا می‌شود.
- [ ] Worker اجرا می‌شود.
- [ ] Super Admin ایجاد شده است.

### قبل از فعال کردن جمع‌آوری خودکار

- [ ] Providerها تست شده‌اند.
- [ ] Apple Enabled یا Podcast Index credentials تنظیم شده‌اند.
- [ ] RSS validation کار می‌کند.
- [ ] Persian classification با مثال‌های واقعی بررسی شده است.
- [ ] Duplicate exact feed/external ID بررسی شده است.
- [ ] Review Queue در دسترس است.
- [ ] SSRF و Redirect validation تست شده است.
- [ ] Logging فعال است.
- [ ] Retry policy و failure retention مشخص است.
- [ ] حقوق و Attribution بررسی شده است.

### بررسی روزانه

- [ ] Worker فعال است.
- [ ] Discovery runs موفق هستند.
- [ ] RSS sync اجرا شده است.
- [ ] Failed jobs بررسی شده‌اند.
- [ ] Review Queue بررسی شده است.
- [ ] Feedهای خراب بررسی شده‌اند.
- [ ] Duplicateها بررسی شده‌اند.
- [ ] تعداد Podcast/Episode رشد داشته است.
- [ ] `health/ready` موفق است.

---

## قابلیت‌هایی که برای تکمیل سیستم باقی مانده‌اند

| قابلیت | وضعیت فعلی | کار باقی‌مانده | اولویت | وابستگی |
|---|---|---|---|---|
| Apple Podcasts Search | **موجود و قابل استفاده** | Live smoke test با شبکه واقعی | Medium | دسترسی شبکه |
| Podcast Index | **نیازمند تنظیمات** | API Key/Secret و live test | High | حساب/credential |
| Seed RSS | **موجود** | بررسی زنده 16 URL و refresh | High | شبکه Publisher |
| Manual Discovery | **موجود** | تست URLهای HTML و RSS | Medium | دسترسی شبکه |
| Persian classifier | **موجود** | تست corpus فارسی واقعی و tuning | High | داده نمونه |
| Ambiguous duplicate review | **پیاده‌سازی نشده** | confidence 82/78 وارد Review شود | High | تصمیم محصول |
| Reclassify UI | **API موجود، UI ندارد** | افزودن فرم reclassify | Medium | UI |
| Decision reason UI | **API موجود، UI ندارد** | افزودن reason و audit visibility | Medium | UI |
| Source create/delete UI | **API موجود، UI ندارد** | ساخت صفحه مدیریت Source | Medium | UI |
| Dedicated Feed Sync History | **پیاده‌سازی نشده** | صفحه واقعی FeedSyncRun | Medium | UI/API |
| BullMQ failed-job UI | **پیاده‌سازی نشده** | Dashboard یا API job inspector | High | Redis/BullMQ |
| Provider website/directory | **پیاده‌سازی نشده** | Adapter و product policy | Medium | طراحی |
| Podcast Index pagination | **ناقص** | nextPage و paging | Medium | API contract |
| Episode author/number/season/type | **ناقص** | استخراج namespaceهای RSS | Medium | Parser |
| XML XXE/DTD policy | **نیازمند بررسی** | تست امنیتی و policy | Critical | Security review |
| Incomplete enclosure URL IP validation | **نیازمند بررسی** | برای URLهای ذخیره‌شده policy جداگانه | High | Security |
| Production deployment | **پیاده‌سازی نشده** | Dockerfile، Helm/K8s/Cloud IaC | Critical | Infrastructure |
| Production backup/restore | **اسکریپت موجود، تست Production ندارد** | تست restore و سیاست retention | High | Production environment |
| RSS Publisher legal policy | **پیاده‌سازی نشده** | Attribution/Copyright policy | Critical | Legal/product |
| Live external service test | **انجام نشده** | smoke test در staging | High | شبکه/Credential |
| Full E2E first-podcast tutorial | **انجام نشده** | اجرای واقعی با DB/Redis/Provider | High | محیط اجرایی |

### Critical

- Production deployment و Secret Management
- XML/DTD security review
- حقوق و Copyright

### High

- Podcast Index credentials و live test
- Failed-job UI
- Ambiguous duplicate review
- E2E first-podcast test
- Production backup/restore

### Medium

- UI برای reclassify/source/decision reason
- Dedicated sync history
- Episode field extraction
- Providerهای آینده

### Low

- بهبودهای گزارش‌گیری و UX، پس از تکمیل Critical/High

---

## واژه‌نامه

- **Candidate:** رکورد پادکست کشف‌شده قبل از ورود نهایی.
- **DiscoverySource:** منبع Provider مانند Apple، Podcast Index یا RSS.
- **DiscoveryRun:** یک اجرای کامل Discovery.
- **DiscoveredPodcast:** Candidate ذخیره‌شده در PostgreSQL.
- **RSS Feed:** XML یا Atom که Podcast و Episodeها را توصیف می‌کند.
- **RSS Importer:** Worker که Feed را می‌خواند و DB را آپدیت می‌کند.
- **RSS Publisher:** API که RSS 2.0 برای Catalog تولید می‌کند.
- **Metadata Only:** فقط Metadata و URL منبع؛ بدون دانلود/ذخیره/Rehost فایل صوتی.
- **Auto Approval:** تأیید خودکار بر اساس score و duplicate.
- **Review Queue:** Candidateهای مبهم برای تصمیم مدیر.
- **Deduplication:** جلوگیری از ورود تکراری با URL، ID و Metadata.
- **Canonical URL:** URL نرمال‌شده برای مقایسه.
- **SSRF:** درخواست سرور به آدرس داخلی یا خصوصی از طریق URL ورودی.
- **BullMQ:** کتابخانه Queue روی Redis.
- **Backoff:** فاصله افزایش‌یافته بین Retryها.
- **Concurrency:** تعداد Jobهای هم‌زمان.
- **FeedSyncRun:** تاریخچه اجرای یک Feed.
- **PodcastSourceIdentity:** ارتباط Podcast واردشده با Provider/external ID.
- **Prisma:** ORM و Migration tool.
- **Prisma migration:** تغییر schema به صورت forward-only.
- **Graceful shutdown:** بستن ایمن Worker/Queue/connection هنگام SIGTERM/SIGINT.
- **Health/Ready:** Endpoint بررسی لiveness/readiness.
- **RDF:** شکل RSS 1.0 با namespace RDF.
- **Atom:** فرمت Feed مبتنی بر XML.
- **Enclosure:** عنصر RSS که URL، MIME و اندازه فایل صوتی را بیان می‌کند.
- **ETag / Last-Modified:** هدرهای Conditional GET.
- **Advisory Lock:** قفل PostgreSQL برای جلوگیری از اجرای هم‌زمان یک عملیات.

