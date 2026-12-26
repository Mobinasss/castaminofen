# Castaminofen v0.1.22 — اصلاحات تصاویر، موبایل و Discovery

این نسخه بر پایه `Castaminofen-v0.1.21-typescript-fix.zip` ساخته شده است.

## 1) نمایش تصویر پروفایل و کاور
- مسیرهای عمومی `/profiles/:handle/avatar` و `/profiles/:handle/cover` دیگر مرورگر را به S3 redirect نمی‌کنند.
- API تصویر را از endpoint خصوصی S3 دریافت می‌کند، نوع محتوای مجاز JPEG/PNG/WebP را بررسی می‌کند و بایت تصویر را با `Content-Type` صحیح برمی‌گرداند.
- این روش به دسترسی مستقیم مرورگر به `S3_PUBLIC_ENDPOINT` و CORS آن وابسته نیست.
- URLهای فرانت‌اند با کلید تصویر یا timestamp cache-bust می‌شوند.
- پیش‌نمایش فوری آواتار و کاور بعد از آپلود به‌روزرسانی می‌شود؛ کلید جدید نیز در auth store ثبت می‌شود.
- برای آواتار پروفایل عمومی fallback حرف اول نام اضافه شده است.

## 2) نوار پایین و جست‌وجو
- مسیر جست‌وجو به عنوان آیتم واقعی نوار پایین موبایل اضافه شده است.
- فیلد جست‌وجوی هدر در موبایل پنهان می‌شود و در دسکتاپ باقی می‌ماند.
- پیکربندی پیش‌فرض موبایل مهمان و کاربر واردشده با آیتم Search هم‌راستا شده است.
- تنظیمات قدیمی منو که Search ندارند نیز در زمان رندر با افزودن Search سازگار می‌شوند.

## 3) پنجره‌های شناور موبایل
- پنجره اعلان در موبایل با عرض viewport و فاصله امن از لبه‌ها ثابت می‌شود.
- منوی سه‌نقطه کارت‌ها به document body پورتال می‌شود تا overflow و transform کارت والد آن را clip نکند.
- منوی کارت در دسکتاپ بر اساس مختصات دکمه بازکننده جای‌گذاری می‌شود؛ در موبایل به پنل تمام‌عرض پایین صفحه تبدیل می‌شود.
- کلیک بیرون پنل و کلید Escape همچنان پنجره را می‌بندند.

## 4) تب حساب داشبورد
- بخش هویت و تصاویر، علایق، کاربران مسدودشده، حریم خصوصی، امنیت و اعلان‌ها به accordionهای باز/بسته تبدیل شده‌اند.
- محدودیت‌های عرض، grid و inputها در موبایل اصلاح شده‌اند تا اسکرول افقی ناخواسته ایجاد نشود.

## 5) Discovery
- Hero اسلایدی برای پادکست‌های محبوب اضافه شده است.
- رتبه‌بندی پادکست‌های محبوب بر اساس مجموع ثانیه‌های شنیده‌شده در ۳۰ روز گذشته انجام می‌شود؛ در نبود داده شنیدن، فهرست پادکست‌های منتخب جایگزین می‌شود.
- تعداد اسلایدها، مدت نمایش هر اسلاید، فعال/غیرفعال‌بودن Hero و اسلاگ یک پادکست انتخابی در پنل مدیریت قابل تنظیم است.
- اسلایدها کنترل قبلی/بعدی و نشانگر موقعیت دارند و هنگام hover یا focus متوقف می‌شوند.
- بخش قسمت‌های تازه به نوار متحرک تبدیل شده و با hover متوقف می‌شود؛ تنظیم reduced-motion رعایت شده است.
- کارت‌های افراد پیشنهادی، نتایج جست‌وجوی کاربران و سازندگان پست‌های ترند تصویر پروفایل دارند؛ در نبود تصویر، حرف اول نام نمایش داده می‌شود.

## 6) فایل‌های مهم
- `apps/api/src/social/avatar-storage.service.ts`
- `apps/api/src/social/social.controller.ts`
- `apps/web/src/components/profile-editor.tsx`
- `apps/web/src/components/profile-social.tsx`
- `apps/web/src/components/app-shell.tsx`
- `apps/web/src/components/media-menu.tsx`
- `apps/web/src/components/listener-dashboard.tsx`
- `apps/web/src/components/discovery-hero.tsx`
- `apps/web/src/components/admin-console.tsx`
- `apps/api/src/catalog/catalog.service.ts`
- `apps/api/src/catalog/catalog.controller.ts`

## 7) بررسی‌ها و محدودیت محیط
- اسکریپت `node scripts/verify-v0.1.22.mjs` اجرا شد: 19/19 بررسی ایستا موفق.
- 14 فایل TypeScript/TSX تغییرکرده با TypeScript `transpileModule` از نظر syntax بررسی شدند: 14/14 موفق.
- اجرای Build کامل ممکن نبود: محیط ساخت این بسته `pnpm` و `node_modules` نصب‌شده ندارد. این موضوع به معنی موفقیت یا شکست Build در محیط مقصد نیست.
- پس از دریافت ZIP، در محیط توسعه پروژه اجرا کنید: `pnpm install --frozen-lockfile`، سپس `pnpm --filter @castaminofen/api build` و `pnpm --filter @castaminofen/web build`.
- برای نمایش تصاویر، تنظیمات `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` باید در API صحیح باشند؛ مسیر نمایش جدید از endpoint خصوصی سمت سرور استفاده می‌کند.
