# Phase 16.2 — ممیزی زیرساخت و قابلیت اطمینان

## نمای وابستگی‌ها

| جزء | نقش | منبع حقیقت | سیگنال سلامت |
|---|---|---|---|
| Next.js Web/PWA | تجربه شنونده، سازنده و مدیریت | API و browser state | HTTP smoke از URL استقرار |
| NestJS API | هویت، مجوز، کاتالوگ، اجتماعی | PostgreSQL | `/api/v1/health/live` و `/ready` |
| PostgreSQL 17 | داده پایدار و تراکنش‌ها | Primary database | `SELECT 1`, backups, restore drill |
| Redis 7 | throttling، cache و queue coordination | ephemeral / rebuildable | `PING`, queue metrics |
| MinIO/S3 | آبجکت‌های رسانه و پروفایل | Object store | Signed bucket `HEAD` در readiness |
| RSS Worker | ingest و refresh فیدها | PostgreSQL + Redis queue | process supervisor و failed-job monitoring |
| Notification Worker | پردازش Outbox | PostgreSQL | process supervisor، lag و retry monitoring |

## اصلاحات و اصول عملیاتی

- readiness اکنون هر سه وابستگی synchronous موردنیاز API را کنترل می‌کند: PostgreSQL، Redis و Object Storage.
- liveness عمداً فقط زنده بودن process را گزارش می‌کند؛ نباید به probe وابستگی‌ها تبدیل شود.
- Redis cache یک optimization است، اما Redis throttler یک وابستگی امنیتی است و در خطا نباید به حافظه محلی fail-open شود.
- Workerها باید با supervisor دارای restart policy اجرا شوند. وضعیت process، queue lag، تعداد jobهای failed/stalled و سن آخرین موفقیت باید مانیتور شود.
- Migration فقط در مرحله release و یک بار برای هر deployment اجرا شود؛ اجرای migration هم‌زمان از تمام replicaها ممنوع است.
- PostgreSQL، Redis و پنل مدیریت MinIO فقط روی شبکه خصوصی قرار گیرند.

## SLO پیشنهادی اولیه برای Staging

این اعداد هدف آزمون اولیه‌اند، نه SLA تضمین‌شده:

- API availability در بازه تست: حداقل 99.5%.
- نرخ خطای درخواست‌های health: کمتر از 1%.
- p95 برای liveness: کمتر از 300ms.
- p95 برای readiness: کمتر از 1000ms.
- هیچ وابستگی ناسالمی نباید readiness را سبز نشان دهد.
- Worker failure باید قابل مشاهده و قابل retry باشد؛ پیام یا job نباید بدون ثبت وضعیت از بین برود.

## ظرفیت و مقیاس‌پذیری

- تست اولیه با 10، 30 و سپس 60 virtual users انجام شود؛ افزایش بار فقط پس از بررسی منابع و نرخ خطا مجاز است.
- تست health به‌تنهایی ظرفیت endpointهای اجتماعی/شنیداری را اثبات نمی‌کند. پس از تثبیت Staging، سناریوهای read/write واقعی با حساب‌ها و داده‌های آزمایشی اضافه شوند.
- PostgreSQL connection pool، Redis memory/eviction، CPU، RSS، event-loop delay، queue lag و MinIO disk I/O باید در داشبورد زیر نظر باشند.
- برای scale-out API، Redis مشترک و storage مشترک الزامی است؛ session یا throttling محلی پذیرفته نیست.
