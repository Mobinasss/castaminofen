# گزارش تغییرات: بیلبورد صفحه اصلی Castaminofen

تاریخ: ۱۴۰۵/۱۰/۰۴ (۲۰۲۶-۱۲-۲۵)

## هدف

اضافه‌شدن یک تجربه Billboard برای صفحه‌های `/fa` و `/en` با رتبه‌بندی ۱۰ پادکست پرشنونده، امکان انتخاب پادکست‌های تبلیغاتی از پنل مدیریت و حفظ Hero قبلی به‌عنوان حالت قابل انتخاب.

## رفتار صفحه اصلی

- حالت پیش‌فرض سمت سرور: `billboard`.
- حالت جایگزین: `classic` که همان `HomeFeaturedHero` قبلی است.
- حالت انتخاب‌شده از تنظیم `PlatformSetting` با کلید `ui.homeHero` خوانده می‌شود.
- در صورت در دسترس نبودن API در زمان رندر صفحه وب، fallback کلاینت/سرور روی `classic` می‌ماند تا Hero قبلی و محتوای موجود صفحه حذف یا پنهان نشوند.
- در حالت Billboard، ستون رتبه‌بندی حداکثر ۱۰ پادکست را نشان می‌دهد.
- جایگاه Sponsored مستقل از رتبه‌بندی ارگانیک است. پادکست تبلیغاتی اگر در رتبه‌بندی واقعی هم باشد، رتبه‌اش حفظ می‌شود و در Spotlight با برچسب ویژه شناخته می‌شود.
- پادکست تبلیغاتی فقط وقتی در خروجی عمومی نمایش داده می‌شود که همچنان `PUBLISHED`، `PUBLIC` و حذف‌نشده باشد.
- انیمیشن چرخش خودکار با تنظیم مدیر، توقف هنگام Hover/Focus و احترام به `prefers-reduced-motion` کنترل می‌شود.
- صفحه فارسی با RTL و صفحه انگلیسی با LTR رندر می‌شود.

## مبنای رتبه‌بندی

رتبه‌بندی Billboard از مجموع `ListeningHistory.listenedSeconds` در ۳۰ روز اخیر محاسبه می‌شود؛ تنها تاریخچه قسمت‌های منتشرشده و پادکست‌های عمومی/منتشرشده در محاسبه وارد می‌شوند. اگر داده شنیدن وجود نداشته باشد، خروجی رتبه‌بندی خالی می‌ماند؛ پادکست تبلیغاتی یا منتخب به‌عنوان «پرشنونده» جا زده نمی‌شود.

## تنظیمات مدیریت

مسیر: پنل مدیریت ← تنظیمات منو ← مدیریت Hero صفحه اصلی.

کلید تنظیم: `ui.homeHero`

نمونه ساختار:

```json
{
  "mode": "billboard",
  "autoRotate": true,
  "billboardIntervalMs": 6500,
  "featuredPodcastIds": ["podcast-id-1", "podcast-id-2"],
  "classicSlideCount": 8,
  "classicIntervalMs": 6500,
  "classicSelectedPodcastSlug": "sample-podcast"
}
```

- `mode`: مقدار `billboard` یا `classic`.
- `autoRotate`: روشن/خاموش کردن چرخش خودکار.
- `billboardIntervalMs`: فاصله زمانی تغییر Spotlight؛ در API بین ۳۰۰۰ تا ۲۰۰۰۰ محدود می‌شود.
- `featuredPodcastIds`: حداکثر ۱۰ شناسه پادکست تبلیغاتی، به ترتیب اولویت انتخاب مدیر.
- `classicSlideCount`: تعداد اسلایدهای Hero قبلی (۱ تا ۱۲).
- `classicIntervalMs`: فاصله زمانی تغییر اسلاید Hero قبلی (۳۰۰۰ تا ۲۰۰۰۰).
- `classicSelectedPodcastSlug`: پادکست شروع‌کننده در Hero قبلی (اختیاری).

فقط Super Admin امکان ذخیره تنظیمات را دارد؛ فهرست انتخاب پادکست‌های تبلیغاتی نیز فقط پادکست‌های منتشرشده و عمومی را برمی‌گرداند.

## APIهای افزوده‌شده

- `GET /api/v1/catalog/home-hero`: تنظیمات عمومی Hero، ۱۰ پادکست پرشنونده، پادکست‌های تبلیغاتی و پادکست شروع‌کننده حالت کلاسیک. این درخواست در وب بدون cache انجام می‌شود تا تنظیمات ذخیره‌شده پس از Refresh سریع اعمال شوند.
- `GET /api/v1/admin/podcasts/options`: گزینه‌های پادکست برای انتخاب در تنظیمات؛ فقط Super Admin.

ذخیره تنظیمات از API موجود استفاده می‌کند:

- `PATCH /api/v1/admin/settings` با کلید `ui.homeHero`.

## فایل‌های اصلی تغییرکرده

- `apps/api/src/catalog/catalog.service.ts`
- `apps/api/src/catalog/catalog.controller.ts`
- `apps/api/src/catalog/catalog.service.spec.ts`
- `apps/api/src/admin/admin.service.ts`
- `apps/api/src/admin/admin.controller.ts`
- `apps/web/src/lib/catalog.ts`
- `apps/web/src/app/[locale]/page.tsx`
- `apps/web/src/components/home-featured-hero.tsx`
- `apps/web/src/components/home-podcast-billboard.tsx` (جدید)
- `apps/web/src/components/admin-console.tsx`
- `apps/web/src/app/globals.css`
- `apps/web/messages/fa.json`
- `apps/web/messages/en.json`

## دیتابیس و Migration

Migration جدید لازم نیست؛ از مدل عمومی موجود `PlatformSetting` استفاده شده است. کلید `ui.homeHero` هنگام اولین ذخیره توسط مسیر upsert موجود ایجاد می‌شود.

## اعتبارسنجی انجام‌شده در محیط تغییر

- بررسی Syntax تمام فایل‌های TypeScript/TSX تغییرکرده با TypeScript Parser: موفق.
- اعتبارسنجی ساختار JSON فایل‌های ترجمه فارسی و انگلیسی: موفق.
- تست واحد برای رتبه‌بندی واقعی، عدم جایگزینی رتبه‌بندی با محتوای تبلیغاتی، محدودسازی مقادیر تنظیمات و حفظ ترتیب تبلیغات اضافه شد.
- اجرای کامل `pnpm lint`, `pnpm typecheck`, `pnpm test` و `pnpm build` در این محیط ممکن نبود؛ پروژه در محیط فعلی `node_modules` نصب‌شده و pnpm اجرایی ندارد. این دستورات باید در سیستم توسعه اجرا شوند.

## دستورات بررسی در سیستم توسعه

```powershell
pnpm home-billboard:verify
pnpm lint
pnpm typecheck
pnpm --filter @castaminofen/api test -- catalog.service
pnpm --filter @castaminofen/web test
pnpm build
```

سپس API و وب را اجرا و هر دو مسیر `/fa` و `/en` را در عرض‌های موبایل، تبلت و دسکتاپ بررسی کنید. تغییر حالت و تبلیغات از پنل مدیریت پس از ذخیره و Refresh صفحه اصلی اعمال می‌شود.
