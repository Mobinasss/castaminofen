# گزارش تحویل مرحله ۸ — هویت اجتماعی شنونده

## دامنه تحویل
این مرحله بر مبنای نسخه `v0.1.6` و با حفظ موتور صوتی، تعاملات اجتماعی و امکانات قبلی تکمیل شده است. تغییرات دیتابیس افزایشی هستند و هیچ جدول یا داده قبلی حذف نمی‌شود.

### قابلیت‌های تکمیل‌شده
- تکمیل مدل پروفایل با کلید تصویر کاور و سه کنترل حریم خصوصی مستقل برای علایق، اشتراک پادکست‌ها/سازندگان و پلی‌لیست‌ها.
- بارگذاری و حذف کاور با همان الگوی امن S3-compatible آواتار: فایل‌های JPEG/PNG/WebP، محدودیت اندازه، کلید تصادفی مختص مالک، اعتبارسنجی مجدد متادیتا در زمان تأیید و حذف فایل قبلی پس از جایگزینی.
- API مدیریت علایق صوتی با فهرست دسته‌بندی‌های فعال، سقف ۳۰ انتخاب، حذف تکراری‌ها و ذخیره تراکنشی.
- نمایش علایق، پادکست‌های اشتراکی عمومی، سازندگان دنبال‌شده‌ای که محتوای منتشرشده دارند و پلی‌لیست‌های عمومی در پروفایل عمومی؛ هر بخش با کنترل حریم خصوصی خودش محافظت می‌شود.
- صفحه مدیریت کاربران مسدودشده و رفع مسدودسازی.
- فهرست تعاملی دنبال‌کنندگان و دنبال‌شوندگان برای کاربران واردشده.
- تکمیل تجربه کاور/آواتار و بهبود چیدمان واکنش‌گرا.

## APIهای افزوده‌شده
- `POST /social/me/cover/upload-url`
- `POST /social/me/cover/confirm`
- `DELETE /social/me/cover`
- `GET /profiles/:handle/cover`
- `GET /social/me/interests`
- `PUT /social/me/interests` با بدنه `{ "categoryIds": ["..."] }`
- `GET /social/me/blocked`

همچنین `PATCH /social/me/privacy` اکنون فیلدهای `showInterests`، `showSubscriptions` و `showPlaylists` را نیز می‌پذیرد.

## Migration
فایل `apps/api/prisma/migrations/20261215110000_phase8_listener_identity/migration.sql` فقط چهار ستون افزایشی به `user_profiles` اضافه می‌کند. پیش از اجرا روی محیط عملیاتی، نسخه پشتیبان تهیه و Migration ابتدا روی Staging اجرا شود.

## تنظیمات موردنیاز
- برای ذخیره کاور، همان تنظیمات S3-compatible آواتار لازم است: `S3_ENDPOINT`، `S3_REGION`، `S3_BUCKET`، `S3_ACCESS_KEY`، `S3_SECRET_KEY` و `S3_FORCE_PATH_STYLE`.
- CORS فضای ذخیره‌سازی باید POST مرورگر به endpoint بارگذاری را برای دامنه وب مجاز کند.
- دسته‌بندی‌های قابل انتخاب باید در جدول `categories` با `isActive=true` موجود باشند.
- URL عمومی API در `NEXT_PUBLIC_API_BASE_URL` باید از مرورگر قابل دسترسی باشد.

## فرمان‌های بررسی
```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/api exec prisma generate
pnpm --filter @castaminofen/api exec prisma validate
pnpm listener-identity:verify
pnpm --filter @castaminofen/api test
pnpm --filter @castaminofen/web test
pnpm lint
pnpm typecheck
pnpm build
```

## محدودیت اعلام وضعیت
در محیط ساخت این بسته، وابستگی‌های Node نصب نبودند و دسترسی شبکه برای نصب بسته‌ها فراهم نبود؛ بنابراین Build واقعی، typecheck، تست‌های Vitest و اعتبارسنجی Prisma در این تحویل اجرا و تأیید نشده‌اند. اسکریپت `listener-identity:verify` صرفاً کنترل ایستای وجود مسیرها و قراردادهای اصلی است و جایگزین تست زمان اجرا نیست.
