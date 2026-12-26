# گزارش اصلاح امنیتی Castaminofen

تاریخ بررسی: 2026-12-26  
مبنای کار: آرشیو `Castaminofen-main(7).zip` دریافت‌شده در همین گفتگو

## دامنه این Patch

این Patch روی دو نقص مرتبط با جداسازی داده‌های سازمانی (Tenant Isolation) در مدیریت رسانه پادکست و اپیزود تمرکز دارد. علاوه بر این، مسیر تأیید آپلود تکی نیز از نظر تعلق رسانه به سازمان و پادکست تقویت شده است. هدف حفظ رفتار فعلی آپلود تک‌مرحله‌ای، Multipart، بازیابی، تکمیل و لغو آپلود بوده است؛ هیچ Migration یا تغییر Schema لازم نشده است.

## یافته اول: حذف رسانه اپیزود متعلق به پادکست دیگر

**فایل:** `apps/api/src/social/avatar-storage.service.ts`  
**متد:** `removePodcastMedia`

### ریسک

قبل از Patch، سرویس تعلق پادکست به سازمان درخواست‌کننده را بررسی می‌کرد، اما رابطه `episodeId` با همان `podcastId` را قبل از انتخاب رکورد رسانه و تغییر اپیزود کنترل نمی‌کرد. در نتیجه اگر شناسه اپیزودی از پادکست دیگری در اختیار درخواست‌کننده قرار می‌گرفت، مسیر حذف می‌توانست روی رکورد اپیزود نامرتبط اثر بگذارد.

### اصلاحات

- برای حذف رسانه اپیزود، وجود `episodeId` اجباری شده است.
- برای حذف کاور پادکست، ارسال `episodeId` رد می‌شود.
- قبل از انتخاب رسانه، اپیزود با شرط هم‌زمان `id` و `podcastId` جست‌وجو می‌شود.
- اگر اپیزود متعلق به پادکست هدف نباشد، درخواست با `NotFoundException` متوقف می‌شود.
- انتخاب رکورد رسانه با `episodeId` دقیق محدود می‌شود؛ کاور پادکست فقط با `episodeId: null` انتخاب می‌شود.
- تغییر اپیزود داخل تراکنش با `updateMany` و شرط `id + podcastId` انجام می‌شود و تعداد رکوردهای تغییرکرده باید دقیقاً یک باشد.
- حذف رکورد رسانه نیز به `objectKey + podcastId + episodeId` محدود شده است.

## یافته دوم: کنترل ناکافی Tenant در عملیات Multipart

**فایل‌ها:**
- `apps/api/src/social/avatar-storage.service.ts`
- `apps/api/src/catalog/catalog.controller.ts`

### ریسک

برخی عملیات Multipart نشست آپلود را با شناسه کاربر، پادکست، کلید شیء و Upload ID پیدا می‌کردند، اما سازمان مسیر در شرط دیتابیس حضور نداشت. همچنین در Controller، شناسه سازمان در دو مسیر ListParts و Abort به سرویس منتقل نمی‌شد.

### اصلاحات

- `multipartPartUrl` نشست را فقط در صورتی پیدا می‌کند که پادکست متعلق به همان سازمان باشد و حذف نشده باشد.
- `multipartListParts` اکنون `organizationId` دریافت می‌کند و همان قید سازمان را در query اعمال می‌کند.
- `completePodcastMultipartUpload` هم برای نشست فعال و هم برای درخواست تکراری تکمیل‌شده، قید سازمان را اعمال می‌کند.
- `abortPodcastMultipartUpload` نیز نشست را با قید سازمان پیدا می‌کند.
- تغییرات اتمیک مربوط به گرفتن Completion Lease، ثبت Completion و گرفتن Abort Lease به قید سازمان پادکست محدود شده‌اند.
- فراخوانی داخلی ListParts هنگام Completion، `organizationId` را حفظ و منتقل می‌کند.
- Controller در مسیرهای Part، ListParts و Abort شناسه سازمان را به سرویس می‌فرستد؛ `void organizationId` حذف شده است.
- در Completion، به‌روزرسانی اپیزود به شرط `id + podcastId` محدود شده و در صورت عدم تطابق، تراکنش Rollback می‌شود.

## تقویت مسیر تأیید آپلود تکی

در `confirmPodcastMediaUpload`:

- جست‌وجوی Upload Session علاوه بر کاربر و پادکست، به سازمان و وضعیت حذف پادکست محدود شده است.
- تغییر کاور اپیزود و فایل صوتی اپیزود با `updateMany` و شرط `id + podcastId` انجام می‌شود.
- اگر اپیزود در پادکست موردنظر وجود نداشته باشد، تراکنش با خطا متوقف می‌شود.

## تست‌های Regression اضافه‌شده

**فایل:** `apps/api/src/social/avatar-storage-recovery.spec.ts`

1. عملیات صدور URL قطعه، ListParts، Abort و Complete باید قید سازمان پادکست را در query داشته باشند.
2. نشست متعلق به سازمان دیگر نباید در عملیات Multipart پیدا شود.
3. حذف فایل صوتی اپیزودی که متعلق به پادکست دیگری است باید با `NotFoundException` متوقف شود.
4. در سناریوی اپیزود نامرتبط، نه جست‌وجوی رکورد رسانه و نه تراکنش حذف نباید اجرا شود.
5. تست‌های قبلی بازیابی Multipart حفظ شده‌اند و Mock مربوط به به‌روزرسانی اپیزود با API جدید `updateMany` همگام شده است.

## فایل‌های تغییرکرده

- `apps/api/src/social/avatar-storage.service.ts`
- `apps/api/src/catalog/catalog.controller.ts`
- `apps/api/src/social/avatar-storage-recovery.spec.ts`
- `SECURITY-REMEDIATION-FA.md` (این گزارش)

## اعتبارسنجی انجام‌شده

### موفق

- TypeScript transpile/syntax diagnostics برای هر سه فایل TypeScript تغییرکرده: بدون خطای Syntax/Transpile.
- `node scripts/verify-production-hardening.mjs`: تعداد 14 از 14 بررسی Static موفق.
- مجموعه 34 اسکریپت `scripts/verify-*.mjs`: تعداد 18 موفق و 16 ناموفق در وضعیت فعلی آرشیو.

### محدودیت اجرای تست

در محیط بررسی، `pnpm` نصب نبود. تلاش Corepack برای دریافت `pnpm@10.32.1` به علت خطای DNS (`EAI_AGAIN registry.npmjs.org`) ناموفق شد. بنابراین وابستگی‌های پروژه نصب نشدند و Vitest، Prisma Client Generation، Typecheck معتبر و تست‌های Integration قابل اجرا نبودند.

اجرای مستقیم `tsc --noEmit -p apps/api/tsconfig.json` نیز به علت نبود وابستگی‌هایی مانند `@nestjs/common` و نبود Prisma Client تولیدشده، خطاهای زنجیره‌ای ایجاد کرد؛ این خروجی را نباید به‌عنوان شکست TypeScript ناشی از Patch تفسیر کرد.

16 اسکریپت Static ناموفق در همین آرشیو عبارت‌اند از:

- `verify-audio-social.mjs`
- `verify-foundation.mjs`
- `verify-groups-notifications.mjs`
- `verify-listener-identity.mjs`
- `verify-messaging.mjs`
- `verify-phase10.mjs`
- `verify-phase16.mjs`
- `verify-phase2.mjs`
- `verify-phase5.mjs`
- `verify-phase6.mjs`
- `verify-phase9.mjs`
- `verify-premium-audio-experience.mjs`
- `verify-social-detail-ui.mjs`
- `verify-social-feed.mjs`
- `verify-ui-refresh.mjs`
- `verify-v0.1.22.mjs`

این بررسی‌ها حوزه‌های مختلفی از پروژه را پوشش می‌دهند و خارج از سه فایل کد تغییرکرده‌اند؛ با این حال بدون اجرای نسخه مبنا نمی‌توان ادعا کرد که تمام شکست‌ها قطعاً پیش از Patch نیز وجود داشته‌اند.

## ملاحظات استقرار

- هیچ Migration جدیدی لازم نیست.
- قبل از Merge، در محیط دارای Node.js و pnpm مطابق نسخه پروژه، `pnpm install --frozen-lockfile` اجرا شود.
- سپس Prisma Client تولید و تست‌های API اجرا شوند.
- تست‌های Integration باید حداقل با PostgreSQL و MinIO واقعی، برای دو سازمان مجزا اجرا شوند.
- سناریوهای منفی باید با نشست معتبر سازمان A و شناسه پادکست/اپیزود سازمان B پوشش داده شوند.
- تا قبل از اجرای تست‌های واقعی و سبز شدن CI، این Patch را نباید تأیید نهایی Production تلقی کرد.
