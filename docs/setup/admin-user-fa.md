# راه‌اندازی سوپرادمین کستامینوفن

پروژه یک فرمان bootstrap امن و تکرارپذیر برای ساخت حساب اولیه مالک پلتفرم دارد. این فرمان حساب را در PostgreSQL می‌سازد و نقش `SUPER_ADMIN` با محدوده `GLOBAL` را از نقش سیستمی ایجادشده توسط migration به آن اختصاص می‌دهد.

## مشخصات حساب اولیه

- نام نمایشی: `Rmin`
- ایمیل: `rmin.alborzi@gmail.com`
- رمز اولیه: همان رمزی که مالک پلتفرم هنگام درخواست bootstrap ارائه کرده است؛ در کد فقط هش Argon2id آن نگهداری می‌شود و متن ساده رمز در مخزن قرار ندارد.

## مراحل اجرا

از پوشه اصلی پروژه:

```powershell
Copy-Item .env.example .env
# مقدار DATABASE_URL را در .env با دیتابیس محلی خود هماهنگ کنید.
corepack pnpm install --frozen-lockfile
pnpm infra:up
pnpm db:generate
pnpm db:deploy
pnpm admin:bootstrap
```

فرمان `pnpm admin:bootstrap` از اسکریپت `apps/api/scripts/seed-super-admin.ts` استفاده می‌کند. در صورت نیاز می‌توان نام و ایمیل را با `SUPER_ADMIN_NAME` و `SUPER_ADMIN_EMAIL` در فایل محلی `.env` تغییر داد. برای ساخت حساب جدید، مقدار `SUPER_ADMIN_PASSWORD` نیز می‌تواند به‌صورت محلی تنظیم شود؛ این مقدار در فایل `.env` بماند و هرگز commit یا منتشر نشود.

## رفتار تکرارپذیر و حفظ حساب

- اجرای مجدد فرمان، حساب یا نقش تکراری ایجاد نمی‌کند.
- اگر حساب فعال از قبل وجود داشته باشد، رمز فعلی آن بازنویسی نمی‌شود؛ برای تغییر رمز از قابلیت تغییر رمز پس از ورود استفاده کنید.
- اگر حساب موجود تعلیق‌شده یا حذف‌شده باشد، فرمان متوقف می‌شود و آن را خودکار فعال نمی‌کند.
- نقش فقط پس از وجود migration و نقش سیستمی `SUPER_ADMIN/GLOBAL` اختصاص داده می‌شود.
- تخصیص نقش در `audit_logs` ثبت می‌شود.
- اطلاعات حساب در PostgreSQL ذخیره می‌شود و با restart برنامه باقی می‌ماند؛ حذف volume دیتابیس یا پاک‌کردن رکوردها آن را از بین می‌برد.

## ورود و بررسی

پس از اجرای موفق فرمان، از صفحه ورود وب با ایمیل و رمز اولیه وارد شوید. مسیر پنل مدیریت:

- فارسی: `/fa/admin`
- انگلیسی: `/en/admin`

برای بررسی نقش در PostgreSQL:

```sql
SELECT u."email", u."status", r."key", r."scope"
FROM "users" AS u
JOIN "user_roles" AS ur ON ur."userId" = u."id"
JOIN "roles" AS r ON r."id" = ur."roleId"
WHERE u."emailNormalized" = lower(trim('rmin.alborzi@gmail.com'))
  AND r."key" = 'SUPER_ADMIN'
  AND r."scope" = 'GLOBAL';
```

باید دقیقاً یک ردیف برگردد. پس از اولین ورود، رمز اولیه را از مسیر تغییر رمز حساب به یک رمز منحصربه‌فرد و قوی تغییر دهید. فایل `.env` را خصوصی نگه دارید و هرگز آن را در مخزن یا ZIP عمومی قرار ندهید.
