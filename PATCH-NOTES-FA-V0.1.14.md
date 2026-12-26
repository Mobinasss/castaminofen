# Castaminofen v0.1.14 – اصلاح نوع payload بازنشرها

## اصلاح
- در `apps/api/src/social/social.service.ts` نوع بازگشتی صریح `Prisma.SocialPostInclude` از helper مربوط به `postInclude` برداشته شد تا TypeScript نوع دقیق و literal مربوط به `reposts.select.user` را حفظ کند.
- عبارت `satisfies Prisma.SocialPostInclude` برای اعتبارسنجی ساختار ورودی Prisma حفظ شد، بدون آنکه نوع دقیق شیء به نوع عمومی Include تقلیل پیدا کند.
- شرط تکراری `viewerId ?` در تنظیم `saves` داخل شاخه‌ای که از قبل به وجود `viewerId` وابسته است حذف شد؛ رفتار منطقی همان است.

## نکته اعتبارسنجی
این بسته در محیط تولید فایل از نظر ساختار ZIP و وجود فایل‌های مورد انتظار بررسی شده است. اجرای واقعی `pnpm typecheck`, `pnpm lint` و `pnpm test` در این محیط انجام نشده؛ بنابراین نتیجه آن‌ها باید در سیستم توسعه‌دهنده تأیید شود.
