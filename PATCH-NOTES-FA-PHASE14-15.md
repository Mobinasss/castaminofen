# گزارش توسعه مراحل ۱۴ و ۱۵ — Castaminofen

## مرحله ۱۴

- API پیشنهاد کاربران بر اساس علایق مشترک عمومی، با حذف کاربران دنبال‌شده و روابط مسدودشده.
- API پیشنهاد پادکست بر اساس علایق انتخابی خود کاربر و تعداد اشتراک عمومی.
- API رتبه‌بندی پلی‌لیست‌های عمومی و پست‌های عمومی بر اساس تعاملات.
- API جستجوی افراد و گروه‌های عمومی.
- دسته‌بندی گروه‌ها با اتصال اختیاری به Category، migration دیتابیس، فیلتر گروه‌ها و انتخاب دسته هنگام ساخت گروه.
- درخواست چت با وضعیت‌های PENDING / ACCEPTED / DECLINED؛ پذیرش درخواست مکالمه خصوصی ایجاد می‌کند. کنترل‌های حریم پیام، مسدودسازی و مالکیت درخواست بررسی می‌شوند.
- رابط کشف اجتماعی در Explore، فیلتر موضوعی گروه‌ها و نمایش درخواست‌های ورودی/ارسالی در Inbox پیام‌ها.
- پاسخ پیشنهادها شامل `explanation` است. علایق خصوصی دیگران و تاریخچه شنیدن خصوصی به‌عنوان سیگنال پیشنهاد عمومی استفاده نمی‌شوند.

## مرحله ۱۵

- Rate limit سراسری با Redis و Lua اتمیک؛ عدم fallback به حافظه محلی.
- Cache با TTL برای پلی‌لیست‌های عمومی محبوب، با invalidation در تغییر تنظیمات حریم پروفایل.
- SSE برای اعلان‌ها با polling ده‌ثانیه‌ای.
- حفظ outbox دیتابیسی پایدار و Worker مستقل برای پردازش اعلان‌ها.
- readiness وابسته به PostgreSQL و Redis؛ metrics شامل حافظه، CPU، uptime و event-loop delay.
- اسکریپت‌های Backup/Restore با checksum، اعتبارسنجی dump و تأیید صریح Restore.
- راهنمای انتشار و rollback افزوده شد.

## فایل‌های اصلی افزوده/تغییریافته

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261215150000_phase14_social_discovery/migration.sql`
- `apps/api/src/social/*`
- `apps/api/src/groups/*`
- `apps/api/src/messaging/*`
- `apps/api/src/common/security/redis-*`
- `apps/api/src/notifications/notifications.controller.ts`
- `apps/api/src/health/health.controller.ts`
- `apps/api/src/modules/app.module.ts`
- `apps/web/src/components/social-discovery.tsx`
- `apps/web/src/components/group-hub.tsx`
- `apps/web/src/components/profile-social.tsx`
- `apps/web/src/components/messages-inbox.tsx`
- `apps/web/src/app/[locale]/explore/page.tsx`
- `scripts/ops/*` و `scripts/verify-phase14.mjs` و `scripts/verify-phase15.mjs`

## نتایج قابل تأیید در این محیط

| بررسی | نتیجه |
|---|---:|
| بررسی‌های ایستای مرحله ۱۴ | 11/11 |
| بررسی‌های ایستای مرحله ۱۵ | 11/11 |
| بررسی‌های production hardening | 12/12 |
| تجزیه نحوی فایل‌های تغییرکرده TS/TSX | 22/22 |
| Parse فایل‌های JSON و pnpm lockfile | موفق |

## محدودیت تأیید نهایی

وابستگی‌های workspace نصب نیستند و `pnpm` در محیط موجود نبود. دریافت pnpm از Corepack نیز به علت خطای DNS در `registry.npmjs.org` انجام نشد. اجرای مستقیم TypeScript نیز با خطاهای نبود ماژول‌هایی مانند `@nestjs/common`، `next` و `@types/node` متوقف شد. بنابراین نتیجه واقعی ESLint، TypeScript typecheck، Vitest، Prisma generate، migration روی دیتابیس، Build و تست بار در این محیط تأیید نشده است.

پس از دریافت بسته در محیط توسعه:

```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/api db:generate
pnpm phase14:verify
pnpm phase15:verify
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm db:status
```

قبل از اجرای migration روی Production حتماً Backup بگیرید. `pnpm build` و `pnpm typecheck` در API اکنون Prisma Client را از schema جاری تولید می‌کنند.

## موارد باقی‌مانده برای Production

- تبدیل SSE polling به Redis Pub/Sub یا WebSocket برای اتصال‌های پرتعداد.
- پردازش و تولید نسخه‌های بهینه آواتار/کاور و تحویل CDN.
- چرخه خودکار retention، حذف/ناشناس‌سازی و پاک‌سازی Object Storage.
- Cache فید و صفحات پرترافیک بیشتر با invalidation امن.
- تست بار، هم‌زمانی و SLO واقعی در staging.
- اتصال سامانه خطایابی متمرکز و هشدارهای عملیاتی.
