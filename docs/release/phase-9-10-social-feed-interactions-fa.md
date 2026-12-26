# گزارش تحویل فارسی — مراحل ۹ و ۱۰ Castaminofen

## خلاصه تحویل

روی آرشیو مرحله ۸، فید اجتماعی و تعاملات پیشرفته به‌صورت افزایشی تکمیل شدند. زیرساخت پروفایل و موتور صوتی قبلی حفظ شده است.

### مرحله ۹ — فید اجتماعی

- فید دنبال‌شوندگان و فید کشف عمومی با صفحه‌بندی مرکب.
- پیشنهاد پادکست از سرویس توصیه‌گر موجود بر اساس علایق/پیشنهادهای تازه.
- انتشار اپیزود و پادکست، اشتراک پلی‌لیست عمومی و صفحه جزئیات پست.
- بارگذاری تدریجی خودکار با `IntersectionObserver` و دکمه جایگزین بارگذاری بیشتر.
- اشتراک فعالیت شنیدن فقط با رضایت دو مرحله‌ای: فعال‌سازی تنظیم حریم خصوصی و انتخاب دستی رویداد.
- تاریخچه شنیدن پیش‌فرض خصوصی است؛ لغو رضایت، پست‌های فعالیت شنیدن قبلی را از فید خارج می‌کند.
- صفحه فهرست پست‌های ذخیره‌شده.

### مرحله ۱۰ — تعاملات اجتماعی پیشرفته

- پسندیدن، ذخیره، بازنشر همراه توضیح.
- دیدگاه و پاسخ یک‌سطحی، ویرایش و حذف توسط مالک.
- واکنش دیدگاه، منشن با `@handle` و اعلان deduplicated.
- گزارش پست، دیدگاه و کاربر.
- ابزار مدیریتی مخفی‌سازی/بازگردانی پست و دیدگاه با ثبت Audit Log.
- محدودیت نرخ روی عملیات پرریسک و کنترل بلاک دوطرفه.

## فایل‌های مهم

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261215120000_phase9_10_social_expansion/migration.sql`
- `apps/api/src/social/social.service.ts`
- `apps/api/src/social/social.controller.ts`
- `apps/api/src/social/social.dto.ts`
- `apps/api/src/admin/admin.service.ts`
- `apps/api/src/admin/admin.controller.ts`
- `apps/web/src/components/community-feed.tsx`
- `apps/web/src/components/social-post-detail.tsx`
- `apps/web/src/components/saved-social-posts.tsx`
- `apps/web/src/components/listener-library.tsx`
- `apps/web/src/components/profile-privacy-settings.tsx`

## بررسی‌های انجام‌شده در این محیط

- بررسی ایستای فید: ۱۸/۱۸.
- بررسی ایستای تعاملات: ۱۷/۱۷.
- Syntax transpilation با TypeScript برای ۱۸ فایل تغییرکرده: صفر خطای نحوی.

**Build واقعی، typecheck کامل، Prisma generate/validate، تست Vitest و Migration روی دیتابیس اجرا نشده‌اند**؛ وابستگی‌های پروژه در محیط این اجرا نصب نیستند. این گزارش ادعای موفقیت آن‌ها را نمی‌کند.

## دستورات پذیرش

```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/api db:generate
pnpm --filter @castaminofen/api exec prisma validate
pnpm social-feed:verify
pnpm social-interactions:verify
pnpm --filter @castaminofen/api test
pnpm --filter @castaminofen/web test
pnpm lint
pnpm typecheck
pnpm build
```

سپس Migration را پس از backup روی Staging اجرا و سناریوهای زیر را دستی بررسی کنید:

1. کاربر بدون رضایت، هیچ فعالیت شنیدنی در فید منتشر نمی‌کند.
2. رضایت روشن + انتخاب یک ردیف تاریخچه، فقط همان اپیزود را به شکل یک پست جداگانه منتشر می‌کند.
3. خاموش کردن رضایت، پست‌های قبلی فعالیت شنیدن را از فید حذف می‌کند.
4. کاربر نمی‌تواند پلی‌لیست خصوصی یا متعلق به دیگری را منتشر کند.
5. کاربر نمی‌تواند پست/دیدگاه دیگری را ویرایش یا حذف کند.
6. دو درخواست هم‌زمان پسند/ذخیره/واکنش برای یک کاربر، ردیف تکراری ایجاد نمی‌کنند.
7. بلاک دوطرفه، فید، جزئیات پست و دیدگاه‌ها را محدود می‌کند.
8. Moderator می‌تواند محتوای گزارش‌شده را مخفی و با ثبت Audit Log بازگرداند؛ حذف کاربر با بازگردانی نظارتی احیا نمی‌شود.
