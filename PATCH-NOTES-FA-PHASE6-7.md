# یادداشت تغییرات فارسی — مرحله ششم و هفتم

## مرحله ششم: امکانات اجتماعی صوت
- واکنش به اپیزود با چهار نوع پسندیدن، دوست‌داشتن، آموزنده‌بودن و خنده‌داربودن.
- محدودیت دیتابیسی یک واکنش برای هر کاربر/اپیزود و قابلیت جایگزینی یا حذف واکنش.
- نمایش شمارنده‌های عمومی بدون افشای شناسه واکنش‌دهندگان.
- دکمه اشتراک‌گذاری اپیزود و پلی‌لیست با Web Share API و fallback کپی پیوند.
- حفظ سیستم قبلی کامنت زمان‌دار، بحث، پاسخ، اعلان و پلی‌لیست عمومی.

## مرحله هفتم: کیفیت، امنیت و Production
- محدودیت بدنه JSON API به ۲۵۶ کیلوبایت.
- محدودیت نرخ اختصاصی برای عملیات اجتماعی پرریسک.
- غیرفعال‌بودن Swagger در Production به‌صورت پیش‌فرض.
- اعتبارسنجی HTTPS برای origin وب و Object Storage در Production.
- افزودن endpoint پایش پایه با توکن اختیاری و مقایسه constant-time.
- افزودن هدرهای امنیتی وب و HSTS در Production.
- حفظ preload صوت در حالت metadata و decode غیرهمزمان تصاویر خارج از viewport.

## فایل‌های مهم
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261215100000_phase6_7_episode_reactions/migration.sql`
- `apps/api/src/social/social.service.ts`
- `apps/api/src/social/social.controller.ts`
- `apps/api/src/main.ts`
- `apps/api/src/health/health.controller.ts`
- `apps/web/src/components/episode-reactions.tsx`
- `apps/web/src/components/share-episode-button.tsx`
- `apps/web/src/components/share-link-button.tsx`
- `docs/release/phase-6-7-social-production-fa.md`

## اعتبارسنجی
دو بررسی ایستای جدید اضافه شده‌اند: `audio-social:verify` و `production-hardening:verify`. اجرای build، typecheck، تست‌های Vitest و اعتبارسنجی Prisma در این محیط انجام نشده است؛ برای جزئیات و پیش‌نیازهای Production گزارش فنی را ببینید.
