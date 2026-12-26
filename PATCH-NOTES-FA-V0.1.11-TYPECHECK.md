# گزارش اصلاحات نسخه 0.1.11 — رفع خطاهای Typecheck و Lint

این بسته بر اساس خروجی واقعی اجرای کاربر از نسخه `v0.1.10-lint-type-repair` تهیه شده است.

## اصلاحات انجام‌شده

### 1) Guards و Lint
- استفاده‌ی runtime از توکن `PrismaService` در دو Guard به‌صورت صریح نگه داشته شد تا تزریق وابستگی NestJS به import نوعی تبدیل نشود.
- این تغییر برای رفع دو خطای `consistent-type-imports` در `admin-roles.guard.ts` و `permissions.guard.ts` اعمال شد.

### 2) GroupsService
- مقادیر اختیاری `description`، `rules`، `parentId` و `details` در ورودی Prisma به `null` نرمال می‌شوند؛ بنابراین `undefined` به فیلدهای nullable دیتابیس ارسال نمی‌شود.
- خطای تراکنش به‌صورت `unknown` بررسی می‌شود و کد `P2002` بدون استفاده از `any` تشخیص داده می‌شود.
- نقش عضو گروه به union محدود نقش‌های معتبر محدود شد.
- بعد از بررسی دسترسی، وجود عضویت نیز به‌صورت صریح کنترل می‌شود تا دسترسی احتمالی به `membership` تعریف‌نشده رخ ندهد.

### 3) MessagingService
- مرتب‌سازی شناسه‌های دو کاربر به مقایسه‌ی مستقیم رشته‌ای تغییر کرد تا خروجی destructuring از `Array.sort()` به `string | undefined` تبدیل نشود.
- ساخت اعضای مکالمه از شکل unchecked صحیح (`userId`) استفاده می‌کند؛ ترکیب FKهای scalar با nested relation قبلی با XOR ورودی Prisma سازگار نبود.
- محاسبه‌ی وضعیت خوانده‌شدن پیام، عضو مقابل مکالمه را یک‌بار پیدا می‌کند و مقدار nullable تاریخ را پیش از مقایسه بررسی می‌کند.

### 4) SocialService
- import تابع `enqueueNotification` که در چند مسیر استفاده می‌شد، اضافه شد.
- فیلتر `UserFollow` با `Prisma.UserFollowWhereInput` صریح و relation filter صحیح ساخته شد.
- فیلدهای nullable شامل `parentId`، `endSeconds`، `episodeId`، `podcastId`، `playlistId` و `timestampSeconds` با `null` نرمال می‌شوند.
- نوع خروجی `postInclude` به `Prisma.SocialPostInclude` محدود شد تا relationهای includeشده، از جمله `reposts.user`، در استنتاج TypeScript حفظ شوند.
- دسترسی به عضو بیستم نتایج صفحه‌بندی‌شده با بررسی وجود عنصر انجام می‌شود.
- خروجی فیلتر پست‌های ذخیره‌شده با type guard صریح از `null` جدا می‌شود.

## بررسی انجام‌شده در محیط ساخت

- بررسی نحوی TypeScript با `typescript.transpileModule` روی پنج فایل تغییرکرده: **۰ diagnostic**.
- اجرای کامل ESLint، Typecheck و Vitest در این محیط ممکن نبود؛ وابستگی‌های پروژه (`node_modules`) در محیط ساخت موجود نیستند.
- بنابراین این گزارش ادعای موفقیت قطعی `pnpm lint` یا `pnpm typecheck` ندارد. تأیید نهایی باید روی سیستم توسعه‌دهنده با وابستگی‌های نصب‌شده انجام شود.

## دستورات تأیید روی سیستم توسعه

```powershell
pnpm lint
pnpm typecheck
pnpm test
```

اگر Typecheck همچنان خطا داد، خروجی کامل و جدید را ارسال کنید؛ خطاهای نسخه‌ی قبلی ممکن است پس از تولید مجدد Prisma Client تغییر شماره خط یا شکل تشخیصی داده باشند.
