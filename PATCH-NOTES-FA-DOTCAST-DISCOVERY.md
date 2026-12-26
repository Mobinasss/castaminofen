# گزارش اصلاحات Discovery و افزودن Dotcast

## ۱. اصلاح تشخیص زبان فارسی

- در Shenoto، اگر عنوان یا توضیحات صفحه حروف متمایز فارسی داشته باشند، locale عمومی و متناقض HTML مانند `en` به‌عنوان زبان واقعی پادکست پذیرفته نمی‌شود.
- وزن شواهد عنوان و توضیحات فارسی در طبقه‌بندی از ۱۵ به ۲۵ افزایش یافت؛ شواهد RSS و قسمت‌ها همچنان مستقل باقی مانده‌اند.
- Candidateهای Shenoto و Dotcast که RSS معتبر ندارند نیز از روی عنوان و توضیحات طبقه‌بندی می‌شوند.
- برای این Candidateها `languageScore`، `languageClassification` و `languageEvidence` ذخیره می‌شود. اگر نتیجه `LIKELY_PERSIAN` یا `DEFINITE_PERSIAN` باشد، زبان ذخیره‌شده `fa` خواهد بود؛ با این حال Candidate همچنان `REVIEW` می‌ماند تا Feed معتبر شود.

## ۲. اصلاح وضعیت Discovery Run

- شمارنده‌های Candidate پس از هر observation در `discovery_runs` به‌روز می‌شوند.
- `sourcesAttempted` با شروع هر Source به‌روزرسانی می‌شود.
- خطاهای سطح کل Run وضعیت را به `FAILED` و `finishedAt` را مقداردهی می‌کنند تا خطاهای معمول Worker باعث باقی‌ماندن Run در `RUNNING` نشوند.
- خاموش‌شدن اجباری یا crash کامل process پیش از اجرای catch همچنان باید توسط مکانیزم stalled-job/retry در BullMQ مدیریت شود.

## ۳. جزئیات خطاهای RSS

- خطای هر URL که برای RSS بررسی می‌شود، همراه URL و علت شکست در `lastError` Candidate ثبت می‌شود.
- Resolver اکنون بین نبود alternate RSS/Atom link، پاسخ HTTP ناموفق، و Feed XML نامعتبر تفاوت می‌گذارد.
- پیدا شدن لینک RSS به‌تنهایی به معنی معتبر بودن Feed نیست؛ فقط Feedی که Resolver آن را parse و validate کند به مسیر Import می‌رود.

## ۴. Provider جدید Dotcast

- Provider مستقل `DotcastProvider` اضافه شد.
- دامنه‌های کاتالوگ مجاز: `dotcast.org`، `www.dotcast.org` و `api.dotcast.org`.
- صفحات عمومی کاتالوگ خوانده می‌شوند و لینک صفحات پادکست استخراج می‌گردد.
- عنوان، توضیحات، تصویر، نویسنده، canonical URL، زبان و لینک RSS/Atom از metadata و HTML استخراج می‌شوند.
- Feedهای مستقیم یا استخراج‌شده از صفحه از همان Resolver امن مشترک عبور می‌کنند.
- Candidate بدون Feed معتبر در وضعیت `REVIEW` باقی می‌ماند و به‌صورت خودکار Import نمی‌شود.
- تنظیمات JSON منبع:
  - `catalogUrls`: آدرس‌های کاتالوگ عمومی
  - `podcastUrls`: صفحات مستقیم پادکست
  - `feedOverrides`: نگاشت slug یا external ID به Feed URL
  - `searchUrlTemplate`: اختیاری؛ فقط برای endpoint جستجوی HTML که واقعاً مستند و در دسترس باشد و باید `{query}` داشته باشد.
- هیچ API خصوصی یا endpoint حدسی برای Dotcast اضافه نشده است.
- Migration افزایشی `20261226113000_add_dotcast_discovery` مقدار `DOTCAST` را به enum اضافه می‌کند؛ Migrationهای قبلی حذف یا بازنویسی نشده‌اند.
- Seed، منبع Dotcast را با کلید `dotcast` ایجاد می‌کند و به‌صورت پیش‌فرض فعال می‌سازد.

### محدودیت پوشش Dotcast

در این نسخه Provider فقط لینک‌هایی را می‌یابد که در کاتالوگ‌های تنظیم‌شده قابل مشاهده باشند یا به‌صورت مستقیم در `podcastUrls` داده شوند. بدون endpoint جستجوی عمومی و مستند یا صفحه‌بندی رسمی، پوشش تمام پادکست‌های Dotcast تضمین نمی‌شود. این محدودیت عمداً با استفاده از endpoint حدسی پنهان نشده است.

## ۵. فایل‌های اصلی تغییرکرده

- `apps/worker/src/discovery/providers/dotcast.ts`
- `apps/worker/src/discovery/providers/dotcast.spec.ts`
- `apps/worker/src/discovery/providers/shenoto.ts`
- `apps/worker/src/discovery/providers/shenoto.spec.ts`
- `apps/worker/src/discovery/classification.ts`
- `apps/worker/src/discovery/classification.spec.ts`
- `apps/worker/src/discovery/rss-resolver.ts`
- `apps/worker/src/discovery/pipeline.ts`
- `apps/worker/src/discovery/pipeline.spec.ts`
- `apps/worker/src/discovery/types.ts`
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261226113000_add_dotcast_discovery/migration.sql`
- `apps/api/scripts/seed-discovery-sources.ts`
- `.env.example`
- `apps/web/src/components/persian-podcast-discovery-center.tsx`
- مستندات Discovery و راهنمای فارسی جمع‌آوری محتوا

## ۶. اعتبارسنجی انجام‌شده

- TypeScript syntax transpilation برای تمام فایل‌های TS/TSX تغییرکرده: موفق.
- Strict TypeScript check برای Provider Dotcast و گراف اصلی Worker Discovery با `strict`، `exactOptionalPropertyTypes` و `noUncheckedIndexedAccess`: موفق. برای وابستگی‌های خارجی فاقد نصب، declaration stub موقت استفاده شد.
- Runtime smoke test برای استخراج Candidate، تشخیص زبان فارسی و Feed URL از صفحه Dotcast mock شده: موفق.
- Runtime check طبقه‌بندی متن فارسی با locale متناقض `en`: امتیاز ۶۰ و `LIKELY_PERSIAN`.
- Full monorepo `pnpm lint`، Vitest، Prisma migration/validate و API/Web full typecheck در این محیط اجرا نشدند؛ `pnpm` و `node_modules` موجود نبودند و دسترسی شبکه برای نصب وابستگی‌ها فراهم نبود. بنابراین این بررسی‌ها Pass اعلام نمی‌شوند.

## ۷. دستورات اجرای تغییرات در محیط توسعه

```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/api db:deploy
pnpm --filter @castaminofen/api db:generate
pnpm --filter @castaminofen/api discovery:seed
pnpm lint
pnpm typecheck
pnpm test
```

متغیرهای جدید در `.env.example` قرار دارند:

```dotenv
DOTCAST_DISCOVERY_ENABLED=true
DOTCAST_DISCOVERY_CATALOG_URLS=https://api.dotcast.org/
DOTCAST_DISCOVERY_PODCAST_URLS=
DOTCAST_DISCOVERY_SEARCH_URL_TEMPLATE=
```

پس از اجرای migration و seed، در Control Center به بخش Discovery > Sources بروید و منبع `Dotcast` را اجرا کنید. Candidateهای بدون Feed معتبر در صف REVIEW باقی خواهند ماند.

## اصلاحات تکمیلی بر اساس اجرای واقعی Discovery

- در Shenoto، علاوه بر RSS alternate link، الگوهای عمومی مشاهده‌شده‌ی `/feed/{slug}` و `/service/api/feed/{feedId}` نیز از HTML استخراج می‌شوند.
- برای کانال‌های Shenoto که صفحه‌شان Feed را اعلام نمی‌کند، URLهای احتمالی عمومی فقط به‌صورت `feedCandidates` برای Probe فرستاده می‌شوند؛ تا زمان اعتبارسنجی RSS، در ستون `feedUrl` ذخیره نمی‌شوند.
- برای Dotcast، بر اساس Feedهای عمومی منتشرشده روی `feed.dotcast.org`، الگوی `{pageSlug}.xml` به‌عنوان Candidate قابل Probe اضافه شده است. این URL فقط پس از اعتبارسنجی واقعی وارد `feedUrl` می‌شود.
- خطای بدون Feed برای Shenoto و Dotcast اکنون زبان HTML/صفحه را به‌عنوان `rssLanguage` امتیاز نمی‌دهد؛ بنابراین امتیاز RSS فقط وقتی Feed واقعاً parse و تأیید شده باشد محاسبه می‌شود.
- Candidateهای بدون Feed همچنان در `REVIEW` باقی می‌مانند؛ هیچ URL حدسی بدون تأیید RSS به Import یا Sync نمی‌رسد.
