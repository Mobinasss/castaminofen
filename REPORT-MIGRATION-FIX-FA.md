# گزارش اصلاح Migration — Castaminofen v0.1.6.1

## مشکل
Migration `20261210183000_listener_experience` هنگام تبدیل نوع ستون‌های enum در PostgreSQL شکست می‌خورد؛ زیرا default قبلی ستون به نوع enum قدیمی وابسته است و PostgreSQL آن را خودکار به enum جدید تبدیل نمی‌کند.

## اصلاح انجام‌شده
- پیش از تغییر نوع `episodes.status`، مقدار default حذف می‌شود.
- پس از تبدیل به `EpisodeStatus`، default برابر `PUBLISHED` با نوع enum جدید بازگردانده می‌شود.
- همین الگو برای `feed_sync_runs.status` با default برابر `QUEUED` اعمال می‌شود.
- هیچ جدول یا رکوردی حذف نشده و هیچ مقدار وضعیت موجودی remap نشده است.

## فایل تغییرکرده
`audio-platform/apps/api/prisma/migrations/20261210183000_listener_experience/migration.sql`

## نحوه اعمال
فایل داخل ZIP را با همان مسیر در پروژه جایگزین کنید. سپس از ریشه پروژه اجرا کنید:

```powershell
pnpm db:migrate
```

اگر Migration قبلاً روی دیتابیس مشترک یا محیط دیگری با موفقیت اجرا شده باشد، فایل migration را بدون بررسی checksum آن محیط تغییر ندهید. این اصلاح برای وضعیتی است که Migration هنوز apply نشده و اجرای آن در shadow database شکست خورده است.

## محدودیت اعتبارسنجی
این بسته اصلاحی به‌صورت ایستا ساخته شده است. اجرای واقعی PostgreSQL/Prisma در محیط کاربر انجام نشده است.
