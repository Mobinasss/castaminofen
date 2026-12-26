# گزارش فنی فارسی — مرحله ششم و هفتم Castaminofen

## خلاصه اجرایی

این تغییرات بر پایه نسخه `v0.1.6` و خروجی مراحل ۳ تا ۵ انجام شده‌اند. ساختار اجتماعی موجود بازاستفاده شده است؛ بنابراین کامنت‌های زمان‌دار، بحث‌های اپیزود، پاسخ‌ها، دنبال‌کردن کاربران، گزارش تخلف، اعلان‌ها و پلی‌لیست‌های عمومی/خصوصی با مدل تازه و موازی جایگزین نشده‌اند.

### مرحله ششم — امکانات اجتماعی مرتبط با صوت

- واکنش مستقیم به اپیزود با چهار نوع `LIKE`، `LOVE`، `INSIGHTFUL` و `LAUGH` اضافه شد.
- هر کاربر برای هر اپیزود فقط یک واکنش فعال دارد؛ انتخاب واکنش دیگر، واکنش قبلی را جایگزین می‌کند و انتخاب مجدد همان واکنش آن را حذف می‌کند.
- آمار عمومی فقط تعداد واکنش‌ها را نمایش می‌دهد و شناسه یا فهرست واکنش‌دهندگان را افشا نمی‌کند.
- صفحه اپیزود واکنش‌ها را با وضعیت فعال کاربر واردشده نشان می‌دهد.
- دکمه اشتراک‌گذاری اپیزود و پلی‌لیست از Web Share API استفاده می‌کند و در صورت نبود آن، کپی پیوند را ارائه می‌دهد.
- پلی‌لیست عمومی و فهرست کشف آن از قبل در محصول وجود داشت؛ مسیرهای قبلی حفظ شده و صفحه عمومی پلی‌لیست نیز دکمه اشتراک‌گذاری دارد.
- کامنت‌ها و بحث‌های زمان‌دار قبلی بدون تغییر مدل حفظ شده‌اند. محدودیت عمق پاسخ و بررسی زمان نسبت به مدت اپیزود همچنان اعمال می‌شود.

### مرحله هفتم — کیفیت، امنیت و انتشار

- بدنه JSON ورودی API به ۲۵۶ کیلوبایت محدود شده است. parser پیش‌فرض Nest غیرفعال شده تا محدودیت جدید قبل از خواندن بدنه اعمال شود.
- روی ایجاد پست، کامنت، بحث، پاسخ، گزارش تخلف و واکنش اپیزود محدودیت نرخ اختصاصی افزوده شده است؛ محدودیت سراسری فعلی نیز حفظ شده است.
- مستندات Swagger در Production به‌صورت پیش‌فرض غیرفعال‌اند. فعال‌سازی استثنایی آن نیازمند `ENABLE_PRODUCTION_API_DOCS=true` است.
- تنظیمات Production اکنون HTTPS بودن `WEB_ORIGIN` و `S3_ENDPOINT`، وجود کلیدهای مستقل و قوی، و وجود تنظیمات ذخیره‌سازی را بررسی می‌کند.
- مسیر `GET /health/metrics` فقط در صورت تنظیم `API_METRICS_TOKEN` فعال است و با هدر `x-metrics-token` محافظت می‌شود. این endpoint اطلاعات پایه uptime و حافظه فرایند را می‌دهد؛ جایگزین سامانه کامل APM/Prometheus نیست.
- وب‌اپ هدرهای امنیتی پایه شامل `X-Content-Type-Options`، `X-Frame-Options`، `Referrer-Policy` و `Permissions-Policy` را می‌فرستد؛ HSTS فقط در Production فعال است.
- `TRUST_PROXY=true` فقط برای استقرار پشت reverse proxy مورد اعتماد تنظیم شود.
- لاگ API فیلدهای حساس متداول را redact می‌کند و پاسخ خطای عمومی شناسه درخواست را برای پیگیری نگه می‌دارد.
- پخش‌کننده صوتی همچنان از `preload=metadata` استفاده می‌کند تا دانلود کامل فایل پیش از درخواست شنونده شروع نشود.

## APIهای افزوده‌شده

| روش | مسیر | دسترسی | شرح |
|---|---|---|---|
| GET | `/api/v1/social/episodes/:episodeId/reactions` | عمومی | تعداد واکنش‌ها، بدون داده هویتی |
| GET | `/api/v1/social/episodes/:episodeId/reaction` | ورود لازم | آمار واکنش‌ها به‌همراه واکنش فعلی کاربر |
| POST | `/api/v1/social/episodes/:episodeId/reaction` | ورود لازم | ثبت یا جایگزینی واکنش؛ body شامل `reaction` |
| DELETE | `/api/v1/social/episodes/:episodeId/reaction` | ورود لازم | حذف واکنش کاربر |
| GET | `/api/v1/health/metrics` | توکن پایش | اطلاعات پایه فرایند؛ فقط با `API_METRICS_TOKEN` |

مقادیر معتبر واکنش: `LIKE`, `LOVE`, `INSIGHTFUL`, `LAUGH`.

## تغییر دیتابیس

یک مدل جدید به نام `EpisodeReaction` و جدول `episode_reactions` افزوده شده است. کلید اصلی مرکب `(userId, episodeId)` مانع ثبت چند واکنش هم‌زمان برای یک کاربر و یک اپیزود می‌شود. حذف کاربر یا اپیزود با `ON DELETE CASCADE` واکنش‌های وابسته را پاک می‌کند.

مهاجرت جدید:

`apps/api/prisma/migrations/20261215100000_phase6_7_episode_reactions/migration.sql`

این مهاجرت باید ابتدا روی staging و پس از تهیه نسخه پشتیبان و تأیید سازگاری، از طریق `pnpm db:deploy` (معادل `prisma migrate deploy`) در محیط Production اعمال شود. از `prisma db push` برای Production استفاده نکنید.

## متغیرهای محیطی جدید/مهم

| متغیر | الزام/کاربرد |
|---|---|
| `API_METRICS_TOKEN` | اختیاری؛ حداقل ۳۲ بایت تصادفی برای فعال‌کردن endpoint پایش |
| `TRUST_PROXY` | فقط اگر API پشت reverse proxy مورد اعتماد است، مقدار `true` |
| `ENABLE_PRODUCTION_API_DOCS` | پیش‌فرض خاموش؛ تنها در صورت ضرورت و با کنترل دسترسی لایه شبکه روشن شود |
| `WEB_ORIGIN` | در Production فهرست originهای دقیق HTTPS، بدون path |
| `S3_ENDPOINT` | در Production آدرس HTTPS سرویس Object Storage |
| `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | کلید اختصاصی و کم‌دسترسی Object Storage |
| `JWT_ACCESS_SECRET`, `IP_HASH_SECRET` | هر دو قوی، مستقل و از Secret Manager تزریق شوند |

## کنترل‌های باقی‌مانده پیش از Production

موارد زیر به زیرساخت و سرویس‌های واقعی مقصد وابسته‌اند و در این بسته قابل تأیید نبودند:

1. نصب و تنظیم PostgreSQL، اجرای migration روی staging، بررسی backup و آزمون restore.
2. اتصال Redis و انتخاب storage مشترک برای rate limit؛ محدودکننده فعلی حافظه‌ای است و در چند replica سهمیه را بین نمونه‌ها به اشتراک نمی‌گذارد.
3. راه‌اندازی APM/مرکز تجمیع لاگ و هشدار برای 5xx، latency، مصرف حافظه، خطای دیتابیس و خطای RSS/رسانه.
4. تنظیم TLS، reverse proxy، محدودیت نرخ لایه edge، WAF، CSP متناسب با دامنه‌های واقعی تصویر و صوت، و محدودیت upload در gateway.
5. بررسی CORS با originهای نهایی و تست cookie/CSRF روی دامنه‌های واقعی.
6. آزمون بار واقعی، آزمون concurrency برای playlist reorder، پخش هم‌زمان، progress writes و feed.
7. بررسی حقوق انتشار/مجوز فایل‌های صوتی و رفتار RSS enclosure، CORS و HTTP Range در CDN یا مبدأ هر ناشر.
8. اجرای تست‌های واحد، typecheck، lint، Prisma validate، build و smoke test در CI یا محیط دارای dependency.

## دستورات اعتبارسنجی در محیط توسعه

```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/api exec prisma generate
pnpm --filter @castaminofen/api exec prisma validate
pnpm db:deploy  # ابتدا روی staging؛ در Production پس از backup و تأیید migration
pnpm audio-social:verify
pnpm production-hardening:verify
pnpm --filter @castaminofen/api test
pnpm --filter @castaminofen/web test
pnpm lint
pnpm typecheck
pnpm build
```

پس از بالا آمدن API و اعمال migration:

```bash
curl http://localhost:4000/api/v1/health/live
curl http://localhost:4000/api/v1/health/ready
```

برای پایش، در صورت تنظیم توکن:

```bash
curl -H "x-metrics-token: $API_METRICS_TOKEN" http://localhost:4000/api/v1/health/metrics
```

## محدودیت‌های صریح این نسخه

- واکنش‌ها فقط برای اپیزود هستند؛ واکنش‌های جداگانه برای کامنت/پست در مدل‌های موجود لایک دارند و سیستم reaction matrix برای همه انواع محتوا اضافه نشده است.
- شمارش و آمار واکنش‌ها aggregate است و analytics پیشرفته، event stream یا داشبورد cohort نیست.
- اشتراک‌گذاری از پیوند canonical صفحه انجام می‌شود؛ کوتاه‌کننده لینک، tracking کمپین و deep-link موبایل اختصاصی پیاده‌سازی نشده است.
- rate limit فعلی Nest در حافظه هر process است؛ برای چند replica باید storage مشترک Redis نصب و پیکربندی شود.
- metrics فقط اطلاعات پایه Node.js را ارائه می‌کند؛ metrics تجاری، tracing توزیع‌شده و APM نیازمند زیرساخت جداگانه است.
- CSP عمداً در API Helmet خاموش مانده تا رسانه و منابع خارجی RSS بدون سیاست نادرست مسدود نشوند. CSP نهایی باید پس از inventory دامنه‌های تصویر/صوت در reverse proxy یا وب‌سرور با گزارش‌گیری ابتدا و سپس enforce شود.
- هیچ ادعایی درباره موفقیت build، typecheck، Prisma validation یا تست runtime در این محیط مطرح نمی‌شود؛ dependencyها نصب نبودند.
