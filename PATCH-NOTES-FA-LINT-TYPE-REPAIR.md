# گزارش اصلاحات تایپ و Lint — Castaminofen v0.1.10

این بسته بر پایه نسخه `v0.1.9` ساخته شده و اصلاحات زیر را در ۳۱ فایل TypeScript/TSX اعمال می‌کند.

## تغییرات

- حذف castهای ناامن `PrismaService as any` و بازگرداندن نوع واقعی Prisma در سرویس‌های Groups، Messaging، Social، Avatar Storage و Notifications.
- حذف annotationهای `any` از callbackهای کوئری و تراکنش‌ها تا نوع خروجی‌ها از Prisma استنتاج شود.
- تایپ‌گذاری تراکنش‌ها با `Prisma.TransactionClient` در اعلان‌ها و عملیات کاتالوگ.
- جایگزینی ورودی‌های بدون نوع در Groups و Notification Preferences با DTO/type مشخص.
- حذف castهای `any` از سرویس مدیریت و استفاده مستقیم از PrismaService.
- تعریف مدل TypeScript برای کامنت‌ها و پاسخ‌های Community Feed و تایپ‌گذاری درخواست‌های API.
- محدود کردن داده‌های ورودی RSS به `unknown` و تبدیل صریح و کنترل‌شده به رکوردهای XML پس از بررسی ساختار داده.
- افزودن توکن‌های صریح `@Inject(...)` برای وابستگی‌های Nest و ثبت مدل‌های DTO با `@ApiExtraModels`؛ این کار ضمن رعایت قانون type-import، از حذف reference زمان اجرا به کلاس‌های DI/DTO جلوگیری می‌کند.
- تبدیل interfaceهای lifecycle به type-only import.

## بررسی‌های انجام‌شده در محیط ساخت

- جست‌وجوی کدهای `any` صریح در فایل‌های TypeScript/TSX زیر `apps` و `packages` (به‌جز کد تولیدشده Prisma): موردی باقی نماند.
- تبدیل نحوی TypeScript برای ۳۱ فایل تغییرکرده: **۰ خطای نحوی**.

## بررسی‌هایی که هنوز اجرا نشده‌اند

اجرای واقعی `pnpm lint`، `pnpm typecheck` و تست‌ها در این محیط ممکن نبود؛ چون وابستگی‌های پروژه نصب نیستند و دسترسی شبکه برای دریافت pnpm از npm registry نیز برقرار نشد. اجرای مستقیم `tsc` بدون وابستگی‌ها، خطاهای ناشی از نبود ماژول‌هایی مانند NestJS و runtime مربوط به Prisma تولید می‌کند و معیار معتبر برای تأیید typecheck پروژه نیست.

بنابراین این نسخه را نباید هنوز «Lint سبز»، «Typecheck سبز» یا «تست‌شده» تلقی کرد. پس از نصب وابستگی‌ها باید دستورات زیر در ریشه پروژه اجرا و خروجی کامل بررسی شود:

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
```
