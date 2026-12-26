# Castaminofen v0.1.12 – اصلاح خطاهای نهایی Typecheck و Lint

این بسته بر اساس خروجی واقعی `pnpm typecheck` و `pnpm lint` نسخه v0.1.11 تهیه شده است.

## تغییرات

1. `apps/api/src/social/social.service.ts`
   - نوع بازگشتی `postInclude` از annotation صریح `Prisma.SocialPostInclude` به استنتاج نوعی همراه با `satisfies Prisma.SocialPostInclude` تغییر کرد. هدف حفظ جزئیات دقیق `select`های تو‌در‌تو برای استنتاج خروجی Prisma، از جمله رابطه `reposts.user` است.
   - در ساخت کامنت، `parentId` در حالت نبود مقدار به `null` تبدیل می‌شود تا با nullable بودن فیلد در Prisma و `exactOptionalPropertyTypes` سازگار باشد.

2. `apps/api/src/common/guards/admin-roles.guard.ts`
   - برای `Reflector` تزریق صریح `@Inject(Reflector)` اضافه شد تا import آن استفاده runtime داشته باشد و نیاز NestJS به توکن تزریق نیز روشن بماند.

3. `apps/api/src/common/guards/permissions.guard.ts`
   - همان اصلاح تزریق صریح `Reflector` انجام شد.

## اعتبارسنجی

- تغییرات با گزارش خطاهای v0.1.11 تطبیق داده شده‌اند.
- ساختار فایل‌های تغییرکرده و محتوای ZIP بررسی شده است.
- اجرای واقعی ESLint، TypeScript typecheck و تست‌ها در محیط تولید این بسته ممکن نبود؛ بنابراین موفقیت این فرمان‌ها ادعا نمی‌شود.

## فرمان‌های بررسی در سیستم توسعه

```powershell
pnpm lint
pnpm typecheck
pnpm test
```


## اصلاح تکمیلی v0.1.13

- نوع بازگشتی `postInclude` به‌صورت صریح `Prisma.SocialPostInclude` اعلام شد. استفاده از `satisfies` فقط سازگاری شیء را بررسی می‌کرد و نوع محدودشده‌ی حاصل از شرط `viewerId` را حفظ می‌کرد؛ در نتیجه TypeScript در مصرف‌کننده‌ی `socialFeed` وجود رابطه‌ی `reposts.user` را تضمین‌شده نمی‌دید. نوع بازگشتی صریح، خروجی Query را با قرارداد Prisma هم‌راستا می‌کند و رابطه‌ی انتخاب‌شده‌ی `user` را در نوع payload قابل دسترس می‌سازد.
- اجرای ESLint/Typecheck در محیط تولید بسته انجام نشده است؛ تأیید نهایی نیازمند اجرای دستورها در محیط محلی پروژه است.
