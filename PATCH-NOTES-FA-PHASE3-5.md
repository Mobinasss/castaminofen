# یادداشت انتشار فارسی — Castaminofen مراحل ۳ تا ۵

نسخه: `v0.1.6-audio-experience`

## تغییرات اصلی

- مدیریت کامل‌تر صف پخش: افزودن به صف، پخش بعدی، جابه‌جایی، حذف و پاک‌کردن صف با حفظ قسمت جاری.
- تایمر خواب زمان‌دار و توقف در پایان قسمت جاری.
- بازیابی موقعیت شنیدن از سرور پس از آماده‌شدن نشست کاربر.
- صفحه‌بندی تاریخچه شنیدن در کتابخانه.
- تجمیع checkpointهای نزدیک یک قسمت در یک ردیف تاریخچه با پنجره عدم فعالیت ۳۰ دقیقه‌ای.
- محاسبه وزن علاقه‌مندی دسته‌ها بر اساس ثانیه‌های شنیده‌شده.
- APIهای دریافت وضعیت دنبال‌کردن پادکست و ذخیره‌بودن قسمت.
- جست‌وجوی کاتالوگ با پوشش دسته‌بندی، برچسب، توضیحات و نام سازنده.
- نمایش دسته‌بندی‌ها در صفحه اختصاصی پادکست.

## بررسی‌های انجام‌شده

- Foundation: 13/13
- Phase 2: 31/31
- Phase 3: 13/13
- Phase 4: 12/12
- Phase 5: 16/16
- Phase 6: 17/17
- Phase 7: 11/11
- Phase 8: 18/18
- Phase 9: 12/12
- Phase 10: 14/14
- Audio Engine: 16/16
- Audio Experience: 17/17
- بررسی نحوی TypeScript/TSX: 126 فایل، بدون خطای نحوی

## مواردی که هنوز تأیید نشده‌اند

به‌دلیل نبود pnpm و عدم دسترسی شبکه برای دریافت pnpm از Registry در محیط ساخت، نصب وابستگی‌ها، Typecheck کامل، اجرای Vitest، Prisma validation و Build واقعی انجام نشده‌اند. این موارد باید در محیط توسعه دارای دسترسی به وابستگی‌ها اجرا شوند.

## فرمان‌های بررسی

```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/api exec prisma generate
pnpm audio:verify
pnpm audio-experience:verify
pnpm --filter @castaminofen/api test
pnpm --filter @castaminofen/web test
pnpm lint
pnpm typecheck
pnpm build
```

گزارش فنی کامل: `docs/release/phase-3-5-audio-listener-discovery-fa.md`
