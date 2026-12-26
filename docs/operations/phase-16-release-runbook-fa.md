# Phase 16.3–16.4 — تست قابلیت اطمینان و Runbook انتشار Staging

## 1. پیش‌نیازها

- محیط Staging جدا از Production با دیتابیس و bucket مستقل.
- دامنه‌های HTTPS و گواهی معتبر برای Web و API.
- Redis با TLS (`rediss://`) و PostgreSQL با `sslmode=require` یا سخت‌گیرانه‌تر.
- S3-compatible storage با HTTPS و کلیدهای least-privilege.
- Secrets از secret manager؛ هیچ secret واقعی در `.env`، Git یا artifact قرار نگیرد.
- حداقل یک replica از هر Worker و مانیتورینگ process/queue.

## 2. Release sequence

1. ثبت commit SHA و ساخت artifact تغییرناپذیر.
2. اسکن secret، dependency، SAST و تولید SBOM.
3. اجرای `pnpm install --frozen-lockfile`، `pnpm lint`، `pnpm typecheck`، `pnpm test` و `pnpm build`.
4. اجرای `pnpm phase16:verify` و تمام verify scriptهای موجود.
5. تهیه backup پیش از migration و تأیید checksum.
6. اجرای migration به‌صورت یک job مستقل؛ سپس rollout API و Worker.
7. اجرای smoke test با `STAGING_API_BASE_URL` و `STAGING_WEB_URL`.
8. اجرای k6 از شبکه‌ای مجاز و بررسی thresholdها.
9. اجرای restore drill روی دیتابیس disposable، نه دیتابیس Staging فعال یا Production.
10. اجرای سناریوهای دستی auth، RBAC، private profile، social, catalog و playback.
11. ثبت نتیجه، زمان، commit SHA، محیط و نام مسئول پذیرش.

## 3. Smoke test

```bash
STAGING_API_BASE_URL=https://api.staging.example.com/api/v1 \
STAGING_WEB_URL=https://staging.example.com \
node scripts/ops/staging-smoke.mjs
```

این تست liveness، readiness و Web HTTP response را بررسی می‌کند. برای readiness باید `database`, `redis` و `objectStorage` همگی `ok` باشند.

## 4. Load test

با نصب k6:

```bash
STAGING_API_BASE_URL=https://api.staging.example.com/api/v1 \
k6 run scripts/ops/k6-smoke.js
```

سناریوی موجود فقط health endpoints را هدف می‌گیرد و ظرفیت API اجتماعی یا پخش صوت را اثبات نمی‌کند. بار را ابتدا در محیط کنترل‌شده و با هماهنگی مالک زیرساخت اجرا کنید. در صورت عبور نکردن thresholdها، تست را متوقف و منابع، DB pool، Redis و event loop را تحلیل کنید.

## 5. Backup و Restore

Backup Production باید رمزگذاری شود. در اسکریپت `backup-postgres.sh`، اگر `NODE_ENV=production` باشد، ابزار `age` و `BACKUP_ENCRYPTION_RECIPIENT` اجباری‌اند. کلید خصوصی decrypt فقط در محیط بازیابی نگهداری شود.

```bash
NODE_ENV=production \
BACKUP_ENCRYPTION_RECIPIENT=age1... \
DATABASE_URL='postgresql://...?...sslmode=require' \
bash scripts/ops/backup-postgres.sh
```

Restore مخرب است و فقط روی دیتابیس هدف تأییدشده انجام شود:

```bash
AGE_IDENTITY=/secure/path/backup-identity.txt \
CONFIRM_RESTORE=YES \
DATABASE_URL='postgresql://...?...sslmode=require' \
bash scripts/ops/restore-postgres.sh ./backups/postgres/castaminofen-....dump.age
```

تمرین restore مستقل روی دیتابیس disposable:

```bash
DATABASE_URL='postgresql://source...' \
RESTORE_TEST_DATABASE_URL='postgresql://disposable-target...' \
RESTORE_TEST_CONFIRM=RESTORE_TO_DISPOSABLE_DATABASE \
bash scripts/ops/backup-restore-drill.sh
```

این اسکریپت schema/data را روی دیتابیس مقصد پاک‌سازی و بازیابی می‌کند؛ مقصد باید کاملاً disposable باشد.

## 6. Rollback و توقف انتشار

- اگر smoke/readiness شکست خورد، rollout را متوقف کنید و ترافیک را به نسخه سالم قبلی برگردانید.
- اگر migration ناسازگار یا destructive است، rollback خودکار فرض نشود؛ forward-fix یا restore فقط با تصمیم incident commander.
- اگر Redis یا storage ناسالم است، API نباید Ready گزارش شود.
- در صورت افزایش 5xx، p95، queue lag یا failed jobs از آستانه، بار را متوقف کنید.
- هر رخداد امنیتی یا احتمال افشای credential مستلزم rotate فوری secret و حفظ audit evidence است.

## 7. Go / No-Go checklist

- [ ] CI سبز روی commit دقیق release.
- [ ] Prisma migration status clean و migration فقط یک‌بار اجرا شده.
- [ ] API readiness: database/redis/objectStorage = ok.
- [ ] Web و API فقط از HTTPS در دسترس‌اند.
- [ ] RBAC/IDOR/CSRF و private-profile acceptance pass.
- [ ] Workerها active و queue lag در محدوده توافق‌شده است.
- [ ] Backup رمزگذاری‌شده و checksum معتبر است.
- [ ] Restore drill موفق و زمان بازیابی ثبت شده است.
- [ ] Load test thresholds پاس شده‌اند و منابع ظرفیت کافی دارند.
- [ ] Alerting، log retention، incident owner و rollback owner مشخص‌اند.
- [ ] ایمیل تراکنشی و account lifecycle یا تکمیل شده یا قابلیت‌های وابسته در Production غیرفعال/محدود شده‌اند.

**وضعیت:** این repository شامل ابزار و runbook پذیرش است؛ استقرار واقعی Staging تا زمانی که حساب زیرساخت، دامنه، secrets و دسترسی deployment فراهم نشود انجام‌شده محسوب نمی‌شود.
