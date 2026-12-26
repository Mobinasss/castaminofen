# یادداشت اصلاحات Castaminofen v0.1.15

## اصلاح خطای socialFeed

در `apps/api/src/social/social.service.ts`، برای query متد `socialFeed`، ساختار `include` به صورت literal محلی تعریف شد و با `as const satisfies Prisma.SocialPostInclude` اعتبارسنجی می‌شود.

هدف این تغییر حفظ نوع دقیق relation تو در توی `reposts.user` در خروجی `findMany` است؛ helper مشترک `postInclude` به دلیل ساختار شرطی آن در این call-site نوع nested را به شکل مورد انتظار حفظ نمی‌کرد. فیلدهای انتخاب‌شده و فیلترهای قبلی فید حفظ شده‌اند.

## وضعیت اعتبارسنجی

این بسته از نظر ساختار ZIP بررسی شده است؛ اجرای `pnpm lint`، `pnpm typecheck`، `pnpm build` یا تست‌ها در این محیط انجام نشده است. لطفاً این دستورات را در محیط پروژه اجرا کنید.
