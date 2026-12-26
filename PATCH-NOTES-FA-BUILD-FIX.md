# گزارش اصلاح خطاهای Build — Castaminofen v0.1.6

تاریخ بررسی: 2026-12-15

## ۱. مبنای اصلاح

این اصلاحات بر اساس خروجی `pnpm build` ارائه‌شده انجام شده‌اند. خطاهای گزارش‌شده در مرحله TypeScript پروژه وب (`apps/web`) رخ داده بودند؛ Build پکیج‌های API و Worker و UI در همان لاگ به مرحله موفقیت رسیده بود.

## ۲. اصلاحات انجام‌شده

### الف) سازگاری TypeScript با `exactOptionalPropertyTypes`

در TypeScript با فعال بودن `exactOptionalPropertyTypes`، تعریف `field?: T` به معنی «فیلد می‌تواند وجود نداشته باشد» است و الزاماً مقدار صریح `undefined` را مجاز نمی‌کند. در چند مسیر، داده‌های API با پراپرتی‌هایی که مقدارشان ممکن بود `undefined` باشد، به مدل‌های UI و Player منتقل می‌شدند.

برای حفظ رفتار فعلی و بدون خاموش‌کردن strict checking، نوع فیلدهای اختیاری در مرزهای مربوط به داده‌های API به‌صورت صریح با `undefined` سازگار شد.

فایل‌های اصلاح‌شده:
- `apps/web/src/lib/catalog.ts`
- `apps/web/src/lib/player-store.ts`
- `apps/web/src/components/listener-actions.tsx`
- `apps/web/src/components/episode-community.tsx`
- `apps/web/src/app/[locale]/episodes/[id]/page.tsx`
- `apps/web/src/app/[locale]/podcasts/[slug]/page.tsx`

این تغییرات شامل فیلدهای metadata مانند `author`، `creatorName`، `artworkUrl`، `durationSeconds`، `coverImageUrl`، `imageUrl`، `publishedAt` و `startAtSeconds` است. هیچ‌یک از قابلیت‌های Player، صف پخش یا deep-link به‌صورت عمدی حذف نشده‌اند.

### ب) تعریف TypeScriptهای React برای پکیج مشترک UI

فایل `packages/ui/src/components/*` مستقیماً از نوع‌های React مانند `ButtonHTMLAttributes`، `HTMLAttributes` و `ReactNode` استفاده می‌کند. وابستگی `@types/react` در خود workspace پکیج UI تعریف نشده بود؛ وجود این وابستگی فقط در workspace وب برای resolve شدن importهای نوعی در مسیر سورس مشترک کافی نبود.

اقدام انجام‌شده:
- افزودن `@types/react: 19.2.2` به `devDependencies` در `packages/ui/package.json`
- همگام‌سازی importer متناظر در `pnpm-lock.yaml`

نوع‌های `ButtonProps` و `CardProps` از نوع‌های استاندارد React ارث‌بری می‌کنند؛ با resolve شدن صحیح Declarationهای React، خطاهای ثانویه `className`، `type` و `children` نیز باید رفع شوند. سورس کامپوننت‌ها برای دور زدن خطا تغییر داده نشده است.

### ج) هشدار خروجی Turbo برای UI

پکیج UI سورس TypeScript را مستقیماً در Next.js مصرف می‌کند و Build مستقل آن فایل خروجی تولید نمی‌کند. برای جلوگیری از انتظار خروجی ساختگی و هشدار `no output files found`، خروجی task مربوط به `@castaminofen/ui#build` در `turbo.json` به‌صورت آرایه خالی تعریف شد.

## ۳. فایل‌های تغییرکرده

- `apps/web/src/lib/catalog.ts`
- `apps/web/src/lib/player-store.ts`
- `apps/web/src/components/listener-actions.tsx`
- `apps/web/src/components/episode-community.tsx`
- `apps/web/src/app/[locale]/episodes/[id]/page.tsx`
- `apps/web/src/app/[locale]/podcasts/[slug]/page.tsx`
- `packages/ui/package.json`
- `pnpm-lock.yaml`
- `turbo.json`

## ۴. نتیجه بررسی‌های قابل اجرا در این محیط

هر ۱۰ اسکریپت بررسی ایستای موجود پروژه اجرا شدند:

| مجموعه | نتیجه |
|---|---:|
| Foundation | 13/13 |
| Phase 2 | 31/31 |
| Phase 3 | 13/13 |
| Phase 4 | 12/12 |
| Phase 5 | 16/16 |
| Phase 6 | 17/17 |
| Phase 7 | 11/11 |
| Phase 8 | 18/18 |
| Phase 9 | 12/12 |
| Phase 10 | 14/14 |
| **مجموع** | **157/157** |

## ۵. محدودیت مهم در تأیید Build نهایی

در محیط فعلی، وابستگی‌های کامل پروژه نصب‌شده نیستند. تلاش برای دریافت pnpm از طریق Corepack با خطای DNS یعنی `EAI_AGAIN registry.npmjs.org` متوقف شد. بنابراین پس از اصلاحات، اجرای واقعی `pnpm install`، `pnpm build`، typecheck وابسته به پکیج‌ها، ESLint و Vitest در این محیط ممکن نشد.

در نتیجه، این بسته شامل اصلاحات منطبق با خطاهای لاگ و بررسی‌های ایستای موفق است؛ اما ادعا نمی‌شود که Build نهایی پس از تغییرات در این محیط با موفقیت اجرا شده است. تأیید قطعی باید پس از نصب وابستگی‌ها در محیط توسعه انجام شود.

## ۶. دستورهای پذیرش در Windows PowerShell

از مسیر ریشه پروژه اجرا کنید:

```powershell
pnpm install --frozen-lockfile
pnpm build
```

در صورت موفقیت Build، بررسی‌های تکمیلی را اجرا کنید:

```powershell
pnpm typecheck
pnpm test
pnpm lint
```

اگر نصب وابستگی‌ها با خطای lockfile مواجه شد، فایل lock را دستی حذف یا بازسازی نکنید؛ ابتدا متن کامل خطا را بررسی کنید.

## ۷. مواردی که عمداً انجام نشد

- `strict` یا `exactOptionalPropertyTypes` غیرفعال نشد.
- خطاهای TypeScript با `any` یا type assertion سراسری پنهان نشدند.
- هیچ migration دیتابیس حذف یا بازنویسی نشد.
- هیچ قابلیت API، احراز هویت، شبکه اجتماعی یا پخش‌کننده عمداً حذف نشد.
- فایل `.env` و مقادیر پیکربندی محیطی تغییر داده نشدند.
