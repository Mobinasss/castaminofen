# تغییرات افزوده‌شده — کشف شنوتو و استخراج RSS

## محدوده تغییر

این تغییرات به سیستم Discovery فعلی افزوده شده‌اند و Providerهای Apple Podcasts، Podcast Index، Seed RSS و Manual را جایگزین نمی‌کنند.

## قابلیت‌ها

- Provider مستقل `ShenotoProvider` در `apps/worker/src/discovery/providers/shenoto.ts`.
- مرور کاتالوگ عمومی `https://shenoto.net/` به‌عنوان مسیر پیش‌فرض؛ استخراج لینک‌های کانال با مسیر `/channel/podcast/` و خواندن صفحات کانال.
- استخراج عنوان، توضیحات، تصویر، canonical URL و نویسنده از Open Graph، HTML و JSON-LD.
- استخراج URLهای RSS/Atom/XML از `link rel=alternate`، مقادیر Feed تعبیه‌شده، لینک‌های عمومی RSS/XML و الگوی عمومی مشاهده‌شده `https://shenoto.net/feed/{slug}`.
- پشتیبانی از `channelUrls`، `catalogUrl`، `feedOverrides` و `searchUrlTemplate` در تنظیمات JSON منبع.
- `searchUrlTemplate` باید `{query}` داشته باشد؛ `{page}` و `{limit}` اختیاری‌اند. endpoint جستجوی رسمیِ تأییدشده‌ای در کد حدس زده نشده است.
- Candidate کانال بدون RSS معتبر با وضعیت `REVIEW` و توضیح `lastError` ذخیره می‌شود؛ به‌صورت خودکار Fail یا Import نمی‌شود. در اجرای بعدی دوباره بررسی می‌شود.
- برای RSSهایی که سازنده از پنل شنوتو در اختیار دارد، `feedOverrides` امکان اتصال URL به slug یا شناسه کانال را می‌دهد؛ Feed همچنان از Resolver امن مشترک عبور می‌کند.
- Provider نتایج صریحاً غیرپادکستی مانند episode را از پاسخ جستجوی JSON کنار می‌گذارد.
- محدودیت‌های SSRF، اعتبارسنجی HTTP(S)، redirect و Feed parsing از `secure-http.ts` و `rss-resolver.ts` موجود استفاده می‌شوند.
- منبع `shenoto` در seed ایجاد می‌شود و به‌صورت پیش‌فرض فعال است؛ با `SHENOTO_DISCOVERY_ENABLED=false` می‌توان آن را غیرفعال کرد.
- پنل مرکز کشف راهنمای Shenoto و پیام `lastError` کاندیداهای بدون RSS را نمایش می‌دهد.

## فایل‌های تغییرکرده/افزوده‌شده

- `apps/worker/src/discovery/providers/shenoto.ts` — Provider جدید.
- `apps/worker/src/discovery/providers/shenoto.spec.ts` — تست‌های Provider.
- `apps/worker/src/discovery/types.ts` — تنظیمات Shenoto.
- `apps/worker/src/discovery/pipeline.ts` — ثبت Provider و مسیر REVIEW برای کانال بدون Feed.
- `apps/worker/src/discovery/pipeline.spec.ts` — تست عدم Fail/Import کانال بدون Feed.
- `apps/api/prisma/schema.prisma` — enum افزایشی `SHENOTO`.
- `apps/api/prisma/migrations/20261226100000_add_shenoto_discovery/migration.sql` — migration افزایشی.
- `apps/api/scripts/seed-discovery-sources.ts` — seed منبع Shenoto.
- `.env.example` — متغیرهای Shenoto.
- `apps/web/src/components/persian-podcast-discovery-center.tsx` — راهنمای منبع و نمایش دلیل REVIEW.
- `docs/PERSIAN-PODCAST-CONTENT-COLLECTION-GUIDE.fa.md` و `docs/PERSIAN-PODCAST-DISCOVERY-IMPLEMENTATION.md` — مستندات.

## راه‌اندازی

```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/api db:deploy
pnpm --filter @castaminofen/api db:generate
pnpm --filter @castaminofen/api discovery:seed
```

سپس Worker را با `DATABASE_URL` و Redis اجرا کنید. در مرکز مدیریت، بخش Discovery > Sources، منبع Shenoto را `Run now` کنید.

برای کانال‌های مشخص، در دکمه Configure تنظیمات منبع را با `channelUrls` وارد کنید. اگر Feed از پنل سازنده دریافت شده، آن را در `feedOverrides` با کلید slug یا شناسه کانال ثبت کنید.

## محدودیت واقعی منبع

راهنمای رسمی شنوتو RSS را در پنل سازنده برای توزیع در برنامه‌های دیگر معرفی می‌کند؛ بنابراین RSS عمومی برای تمام کانال‌ها تضمین‌شده نیست. در این حالت Candidate حفظ می‌شود و فقط پس از یافتن یا تنظیم Feed واقعی و اعتبارسنجی آن وارد مسیر Import خواهد شد.

## بررسی‌های انجام‌شده در این محیط

- TypeScript syntax transpilation برای تمام فایل‌های TS/TSX تغییرکرده: موفق.
- Type-check مستقل Provider جدید با `strict` و `exactOptionalPropertyTypes`: موفق.
- Runtime smoke tests با پاسخ‌های HTTP mock شده برای کاتالوگ، metadata، RSS alternate و JSON search: موفق.
- Full Vitest / monorepo typecheck / Prisma generate و migration اجرا نشدند؛ `node_modules` در محیط موجود نبود و Corepack برای دریافت pnpm به registry دسترسی DNS نداشت. این موارد باید در محیط توسعه پروژه اجرا شوند.


## اصلاحات جدید و Provider دات‌کست

### اصلاحات Shenoto و RSS
- اگر عنوان/توضیحات قابل مشاهده دارای حروف ویژه فارسی باشد، مقدار locale عمومی و متناقض صفحه (`en` و مشابه آن) به‌عنوان زبان کانال پذیرفته نمی‌شود و زبان `fa` استنباط می‌شود.
- وزن شواهد عنوان و توضیحات فارسی از ۱۵ به ۲۵ افزایش یافته است؛ بنابراین عنوان و توضیحات فارسی حتی در صورت نبود RSS یا زبان متناقض صفحه، می‌توانند Candidate را به `LIKELY_PERSIAN` برسانند، نه اینکه صرفاً به‌خاطر locale صفحه غیر فارسی تلقی شود.
- تلاش‌های RSS برای هر URL اکنون در `lastError` ثبت می‌شوند؛ خطا بین HTTP status، نبود alternate link، و Feed XML نامعتبر تفکیک می‌شود.
- شمارنده‌های Candidate در `discovery_runs` پس از هر observation به‌روز می‌شوند و `sourcesAttempted` هنگام شروع هر Source افزایش می‌یابد؛ بنابراین در بارگذاری مجدد تب Runs، پیشرفت اجرا قبل از نهایی‌شدن Run نیز قابل مشاهده است.
- خطاهای سطح کل Run (برای نمونه شکست query منابع یا شمارنده‌ها) اکنون Run را با `FAILED` و `finishedAt` نهایی می‌کنند، به‌جای اینکه در حالت `RUNNING` باقی بماند. قطع اجباری/خاموش‌شدن خود Worker همچنان نیازمند مکانیزم بازیابی Job در BullMQ است.

### Dotcast
- Provider مستقل `DotcastProvider` افزوده شد؛ دامنه‌های کاتالوگ مجاز: `dotcast.org`، `www.dotcast.org` و `api.dotcast.org`.
- صفحات عمومی کاتالوگ بررسی می‌شوند و لینک صفحات پادکست استخراج می‌گردد.
- عنوان، توضیحات، تصویر، canonical URL، نویسنده، زبان و RSS/Atom از metadata و لینک‌های صفحه استخراج می‌شوند.
- RSSهای لینک‌شده فقط از مسیر Resolver امن و اعتبارسنجی RSS/Atom عبور می‌کنند.
- Candidate بدون Feed معتبر حذف نمی‌شود؛ با وضعیت `REVIEW` و جزئیات تلاش‌های RSS نگه‌داری می‌شود.
- تنظیمات JSON منبع: `catalogUrls`، `podcastUrls`، `feedOverrides` و `searchUrlTemplate` اختیاری.
- هیچ API جستجوی خصوصی یا endpoint حدسی برای Dotcast اضافه نشده است؛ در صورت وجود endpoint مستند و قابل دسترس، `searchUrlTemplate` قابل تنظیم است.
- Provider جدید با enum افزایشی `DOTCAST` و Migration جداگانه اضافه شده و Providerهای موجود را تغییر نمی‌دهد.

### فایل‌های افزوده/تغییریافته
- `apps/worker/src/discovery/providers/dotcast.ts`
- `apps/worker/src/discovery/providers/dotcast.spec.ts`
- `apps/worker/src/discovery/providers/shenoto.spec.ts`
- `apps/worker/src/discovery/classification.ts`
- `apps/worker/src/discovery/rss-resolver.ts`
- `apps/worker/src/discovery/pipeline.ts`
- `apps/worker/src/discovery/types.ts`
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261226113000_add_dotcast_discovery/migration.sql`
- `apps/api/scripts/seed-discovery-sources.ts`
- `.env.example`
- `apps/web/src/components/persian-podcast-discovery-center.tsx`
- `docs/PERSIAN-PODCAST-CONTENT-COLLECTION-GUIDE.fa.md`
