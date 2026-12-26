# گزارش اصلاح خطاهای TypeScript در API

## اصلاحات

1. در `apps/api/src/main.ts` نوع برنامه Nest به `NestExpressApplication` مشخص شد تا متدهای مختص Express یعنی `set` و `useBodyParser` از طریق نوع صحیح در دسترس باشند. این تغییر رفتار runtime یا تنظیمات امنیتی را تغییر نمی‌دهد؛ فقط نوع adapter را صریح می‌کند.
2. در `apps/api/src/social/social.service.ts` استخراج handle از گروه regex در برابر `undefined` ایمن شد. فقط captureهای موجود وارد فهرست handleها می‌شوند.

## اعتبارسنجی

این بسته اصلاحات منبع را اعمال می‌کند؛ اجرای `pnpm typecheck`, `pnpm lint` و `pnpm build` باید روی محیط توسعه دارای وابستگی‌های نصب‌شده انجام شود. رفع این دو خطای TypeScript به معنی رفع خطاهای ESLint نیست.

## دستورات بررسی

```powershell
pnpm typecheck
pnpm --filter @castaminofen/api build
pnpm lint
pnpm build
```
