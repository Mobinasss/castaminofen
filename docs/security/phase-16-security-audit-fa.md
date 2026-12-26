# گزارش ممیزی امنیتی فاز 16.1 — Castaminofen

## دامنه و روش

این ممیزی بر اساس سورس نسخه `v0.1.15` انجام شده و شامل بازبینی ایستا و طراحی کنترل‌های قابل تکرار است. این سند **گزارش نفوذپذیری مستقل، تست نفوذ خارجی یا تأیید امنیت Production نیست**. موارد نیازمند دسترسی به محیط مستقر در بخش «پذیرش عملیاتی» آمده‌اند.

## کنترل‌های مشاهده‌شده در سورس

| حوزه | کنترل موجود | ارزیابی / اقدام |
|---|---|---|
| رمز عبور | Argon2id، محدودیت طول و پاسخ عمومی Login | حفظ شود؛ سناریوهای abuse و reset ایمیل هنوز نیازمند تکمیل‌اند. |
| نشست | Access JWT کوتاه‌عمر، refresh opaque هش‌شده، rotation و replay detection | مدل مناسب؛ تست E2E چند دستگاه و revoke باید در Staging اجرا شود. |
| CSRF / Origin | Double-submit CSRF و allowlist دقیق Origin در جریان‌های cookie | حفظ شود؛ دامنه‌ها و proxy واقعی در Staging تأیید شوند. |
| RBAC | مجوزهای نرمال‌شده و عضویت سازمانی | تست ماتریس نقش/منبع در پذیرش لازم است. |
| Throttling | Redis-backed atomic throttler و محدودیت‌های حساس route | وابستگی Redis اکنون در readiness کنترل می‌شود؛ تست چند replica لازم است. |
| ورودی HTTP | DTO validation، whitelist، رد فیلد ناشناخته و محدودیت JSON | حفظ شود؛ محدودیت‌های multipart و payload هر endpoint جداگانه بررسی شوند. |
| لاگ | Pino و حذف Authorization/Cookie/Set-Cookie و فیلدهای محرمانه | هدرهای CSRF و metrics نیز به redaction اضافه شدند. |
| اسرار Production | بررسی طول و استقلال JWT/IP hash secret | TLS اجباری برای PostgreSQL و Redis و HTTPS برای S3 در startup enforce می‌شود. |
| ذخیره‌سازی شیء | Presigned POST کوتاه‌عمر، کلید غیرقابل حدس و تطبیق نوع/اندازه در confirm | دسترسی bucket اکنون در readiness probe می‌شود؛ تست policy و lifecycle در محیط واقعی لازم است. |
| پاسخ Cache | API با `private, no-store` | حفظ شود؛ CDN نباید پاسخ‌های احراز هویت‌شده را cache کند. |

## اصلاحات اعمال‌شده در این فاز

1. Production API دیگر با `DATABASE_URL` فاقد `sslmode=require`, `verify-ca` یا `verify-full` راه‌اندازی نمی‌شود.
2. Production Redis باید از `rediss://` استفاده کند.
3. `X-CSRF-Token` و `X-Metrics-Token` در لاگ درخواست redact می‌شوند.
4. readiness اکنون PostgreSQL، Redis و bucket ذخیره‌سازی S3-compatible را بررسی می‌کند.
5. تست Staging در صورت ناسالم بودن هرکدام از این سه وابستگی fail می‌شود.

## ریسک‌ها و محدودیت‌های باز

- Email verification، password reset و دعوت‌نامه با ایمیل تا زمان اتصال provider و تکمیل abuse controls آماده Production نیستند.
- تست نفوذ مستقل، SAST/DAST، اسکن dependency و تولید SBOM باید در pipeline سازمانی فعال شوند.
- سیاست retention، حذف کامل حساب، data export و پاسخ به رخداد باید با الزامات حقوقی حوزه انتشار نهایی شوند.
- امنیت محتوای تصویری باید با اسکن/بازکدگذاری فایل و محدودیت‌های bucket در محیط رسانه نهایی تکمیل شود؛ MIME و اندازه به‌تنهایی جایگزین اعتبارسنجی محتوای فایل نیستند.
- دسترسی‌های S3 باید least-privilege باشند؛ کلید سرویس API نباید مجوز مدیریت bucket یا حذف گسترده داشته باشد.
- Redis و PostgreSQL نباید از اینترنت عمومی قابل دسترس باشند؛ TLS جایگزین محدودسازی شبکه نیست.

## پذیرش امنیتی الزامی پیش از انتشار عمومی

- [ ] اجرای ماتریس RBAC برای OWNER/ADMIN/EDITOR/ANALYST و کاربر عادی.
- [ ] تست عدم دسترسی به منابع کاربر دیگر (IDOR) در پروفایل، پیام، گروه، پست، playlist و listening history.
- [ ] تست private profile، block و visibility در feed، search، comments و repost.
- [ ] تست refresh replay، logout، revoke و تغییر رمز عبور در دو مرورگر/دستگاه.
- [ ] تست CSRF با Origin نامعتبر، توکن مفقود و توکن نامنطبق.
- [ ] تست throttling از دو replica API با Redis مشترک.
- [ ] تست upload با MIME جعلی، اندازه غیرمنتظره، کلید متعلق به کاربر دیگر و grant منقضی.
- [ ] بازبینی دسترسی bucket، CORS، encryption-at-rest، versioning و lifecycle.
- [ ] اجرای dependency audit، secret scan، SAST و تست نفوذ مستقل.

**نتیجه:** اصلاحات hardening مشخص در سورس اعمال شده‌اند؛ انتشار عمومی تا تکمیل موارد پذیرش عملیاتی و بازبینی مستقل امنیتی مجاز تلقی نمی‌شود.
