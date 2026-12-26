# گزارش تحویل Phase 10 — شبکه اجتماعی صوت‌محور Castaminofen

## خلاصه

در این مرحله، زیرساخت اولیه انتشار و تعاملات اجتماعی به پروژه افزوده شد. ساختار فعلی Phase 6 حفظ شده و قابلیت‌های جدید با مدل‌ها و مسیرهای مستقل پیاده‌سازی شده‌اند تا کامنت‌های اپیزود با کامنت‌های پست عمومی مخلوط نشوند.

## تصمیم محصولی اجراشده

- فید فعالیت با الهام از X و تمرکز بر محتوای صوتی
- اتصال پست به یک اپیزود یا پادکست موجود
- امکان درج زمان مشخص از اپیزود
- بحث و پاسخ یک‌سطحی با الهام از Reddit
- حفظ ساختار EpisodeDiscussion به‌عنوان فضای بحث تخصصی اپیزود
- عدم افزودن subreddit عمومی، پیام خصوصی، اتاق زنده یا آپلود ویدئو

## Backend و دیتابیس

### مدل‌های افزوده‌شده

- `SocialPost`: متن، نویسنده، اپیزود/پادکست اختیاری، timestamp، سطح نمایش و حذف نرم
- `SocialPostLike`: رابطه یکتای کاربر و پست
- `SocialPostRepost`: رابطه یکتای بازنشرکننده و پست
- `SocialPostComment`: کامنت و پاسخ یک‌سطحی
- `SocialPostVisibility`: نمایش عمومی یا محدود به دنبال‌کنندگان

### مسیرهای API افزوده‌شده

- `POST /social/posts`
- `GET /social/posts/feed?cursor=...`
- `GET /social/posts/:postId`
- `PATCH /social/posts/:postId`
- `DELETE /social/posts/:postId`
- `POST/DELETE /social/posts/:postId/like`
- `POST/DELETE /social/posts/:postId/repost`
- `GET/POST /social/posts/:postId/comments`
- `GET /social/users/:userId/posts`
- `GET /profiles/:handle/posts`
- `GET /catalog/episodes/search?q=...`

فید پست‌ها از cursor مرکب زمان و شناسه استفاده می‌کند. مسیر قدیمی `/social/feed` برای سازگاری با داشبورد فعلی حفظ شده و همچنان اپیزودهای تازه سازندگان دنبال‌شده را ارائه می‌کند.

## کنترل دسترسی و ایمنی

- ایجاد، ویرایش و حذف پست به کاربر احراز هویت‌شده وابسته است.
- ویرایش و حذف فقط برای مالک پست مجاز است.
- پست‌های حذف‌شده با `deletedAt` نرم حذف می‌شوند.
- بلاک دوطرفه در خواندن پست و تعاملات اعمال می‌شود.
- پست‌های FOLLOWERS فقط برای نویسنده و دنبال‌کنندگان مجاز نمایش داده می‌شوند.
- تنظیمات `showActivity` و حریم خصوصی پروفایل در خواندن فید/فعالیت لحاظ می‌شوند.
- گزارش پست و کامنت پست به مدل موجود ModerationReport متصل شده؛ ثبت گزارش به معنی تأیید تخلف یا انجام moderation نیست.
- اعلان‌های لایک، کامنت و بازنشر در کنار عملیات مربوطه ثبت می‌شوند.

## رابط کاربری

- صفحه جدید `/{locale}/community` برای فارسی و انگلیسی
- اضافه‌شدن لینک جامعه به ناوبری دسکتاپ و موبایل
- composer با جست‌وجوی اپیزود و اتصال اختیاری
- نمایش اپیزودهای تازه سازندگان دنبال‌شده
- نمایش پست‌ها، لایک، کامنت، پاسخ، بازنشر، گزارش و حذف پست خود
- نمایش فعالیت اجتماعی در پروفایل عمومی
- پیوند زمان‌دار به صفحه اپیزود با پارامتر `t`

## فایل‌های مهم

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261214230000_phase10_social_posts/migration.sql`
- `apps/api/src/social/social.dto.ts`
- `apps/api/src/social/social.controller.ts`
- `apps/api/src/social/social.service.ts`
- `apps/api/src/social/social.service.spec.ts`
- `apps/api/src/catalog/catalog.controller.ts`
- `apps/api/src/catalog/catalog.service.ts`
- `apps/web/src/app/[locale]/community/page.tsx`
- `apps/web/src/components/community-feed.tsx`
- `apps/web/src/app/[locale]/profiles/[handle]/page.tsx`
- `apps/web/src/components/app-shell.tsx`
- `apps/web/src/components/listener-actions.tsx`
- `apps/web/src/lib/player-store.ts`
- `apps/web/src/app/globals.css`
- `scripts/verify-phase10.mjs`

## موارد خارج از محدوده و TODO

1. ویرایش و حذف کامنت‌های پست در UI و API
2. bookmark پست و فید ذخیره‌شده
3. بازنشر همراه با متن توضیحی (quote repost)
4. بارگذاری audio clip پس از تعیین سیاست storage، محدودیت حجم و moderation
5. ابزار moderation کامل برای بررسی و تصمیم‌گیری روی گزارش‌ها
6. تست بار و ایندکس‌گذاری مبتنی بر داده واقعی برای فید بزرگ
7. یکپارچه‌سازی کامل یک timeline واحد که پست‌ها و اپیزودهای تازه را بر اساس زمان در یک جریان ادغام کند؛ در نسخه حاضر اپیزودهای تازه در بخش مجزا نمایش داده می‌شوند.
8. رابط کاربری انتخاب پادکست به‌عنوان پیوست مستقل؛ در این نسخه انتخاب اپیزود پشتیبانی می‌شود و API از podcastId نیز پشتیبانی می‌کند.
9. بررسی دسترسی و seek زمان‌دار در مرورگرهای موبایل واقعی.

## اعتبارسنجی

- اسکریپت بررسی ایستای Phase 10 برای کنترل وجود مدل‌ها، migration، APIها، صفحه جامعه، ناوبری و تست‌ها افزوده شده است.
- اجرای build کامل، Prisma validation/generate، تست API و تست مرورگر در این محیط انجام نشده؛ وابستگی‌های پروژه نصب نیستند و سرویس PostgreSQL در دسترس این محیط نیست.
- بنابراین این گزارش تحویل کد و بررسی ایستا را ثبت می‌کند، نه تأیید اجرای موفق production یا migration روی دیتابیس واقعی.

## دستورات لازم در محیط توسعه

```bash
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm phase10:verify
pnpm --filter @castaminofen/api typecheck
pnpm --filter @castaminofen/api test
pnpm --filter @castaminofen/web typecheck
pnpm --filter @castaminofen/web test
pnpm --filter @castaminofen/api build
pnpm --filter @castaminofen/web build
```

قبل از اجرای migration در محیط production، از دیتابیس backup بگیرید و ابتدا migration را در staging اجرا کنید.
