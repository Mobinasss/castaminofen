export const typographyTokens = [
  { key: 'body', fa: 'متن عمومی', en: 'Body text', desktop: 14, mobile: 14 },
  { key: 'secondary', fa: 'متن ثانویه', en: 'Secondary text', desktop: 13, mobile: 13 },
  { key: 'muted', fa: 'متن کم‌رنگ', en: 'Muted text', desktop: 12, mobile: 12 },
  { key: 'heading1', fa: 'عنوان H1', en: 'Heading H1', desktop: 44, mobile: 36 },
  { key: 'heading2', fa: 'عنوان H2', en: 'Heading H2', desktop: 28, mobile: 24 },
  { key: 'heading3', fa: 'عنوان H3', en: 'Heading H3', desktop: 22, mobile: 20 },
  { key: 'heading4', fa: 'عنوان H4', en: 'Heading H4', desktop: 18, mobile: 18 },
  { key: 'heading5', fa: 'عنوان H5', en: 'Heading H5', desktop: 16, mobile: 16 },
  { key: 'heading6', fa: 'عنوان H6', en: 'Heading H6', desktop: 14, mobile: 14 },
  { key: 'button', fa: 'دکمه‌ها', en: 'Buttons', desktop: 14, mobile: 14 },
  { key: 'menu', fa: 'منوها', en: 'Menus', desktop: 13, mobile: 13 },
  { key: 'submenu', fa: 'زیرمنوها', en: 'Submenus', desktop: 12, mobile: 12 },
  { key: 'formLabel', fa: 'برچسب فرم', en: 'Form labels', desktop: 13, mobile: 13 },
  { key: 'placeholder', fa: 'متن راهنمای ورودی', en: 'Placeholders', desktop: 13, mobile: 13 },
  { key: 'input', fa: 'ورودی‌ها', en: 'Inputs', desktop: 14, mobile: 16 },
  { key: 'textarea', fa: 'متن‌نگارها', en: 'Text areas', desktop: 14, mobile: 16 },
  { key: 'card', fa: 'متن کارت‌ها', en: 'Card text', desktop: 14, mobile: 14 },
  { key: 'cardTitle', fa: 'عنوان کارت', en: 'Card titles', desktop: 18, mobile: 17 },
  { key: 'cardDescription', fa: 'توضیحات کارت', en: 'Card descriptions', desktop: 13, mobile: 13 },
  { key: 'discussionTitle', fa: 'عنوان بحث', en: 'Discussion titles', desktop: 18, mobile: 17 },
  { key: 'post', fa: 'متن مطلب', en: 'Post text', desktop: 15, mobile: 15 },
  { key: 'comment', fa: 'نظرها', en: 'Comments', desktop: 14, mobile: 14 },
  { key: 'profileInfo', fa: 'اطلاعات پروفایل', en: 'Profile information', desktop: 13, mobile: 13 },
  { key: 'contentTitle', fa: 'عنوان محتوا', en: 'Content titles', desktop: 32, mobile: 25 },
  { key: 'contentDescription', fa: 'توضیحات محتوا', en: 'Content descriptions', desktop: 16, mobile: 15 },
  { key: 'playerControl', fa: 'کنترل‌های پخش‌کننده', en: 'Player controls', desktop: 13, mobile: 13 },
  { key: 'notification', fa: 'اعلان‌ها', en: 'Notifications', desktop: 13, mobile: 13 },
  { key: 'tooltip', fa: 'راهنماها', en: 'Tooltips', desktop: 12, mobile: 12 },
  { key: 'adminTable', fa: 'جدول‌های مدیریت', en: 'Admin tables', desktop: 13, mobile: 13 },
  { key: 'adminForm', fa: 'فرم‌های مدیریت', en: 'Admin forms', desktop: 13, mobile: 14 },
  { key: 'adminPanel', fa: 'پنل‌های مدیریت', en: 'Admin panels', desktop: 14, mobile: 14 },
  { key: 'footer', fa: 'پاورقی', en: 'Footer', desktop: 12, mobile: 12 }
] as const;

export type TypographyToken = typeof typographyTokens[number]['key'];
export type TypographySettings = Record<TypographyToken, { desktop: number; mobile: number }>;

export const defaultTypographySettings: TypographySettings = Object.fromEntries(
  typographyTokens.map(({ key, desktop, mobile }) => [key, { desktop, mobile }])
) as TypographySettings;

export function normalizeTypographySettings(value: unknown): TypographySettings {
  const record = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  return Object.fromEntries(typographyTokens.map(({ key, desktop, mobile }) => {
    const stored = record[key] && typeof record[key] === 'object' && !Array.isArray(record[key])
      ? record[key] as Record<string, unknown>
      : {};
    const validSize = (size: unknown, fallback: number, minimum: number) =>
      typeof size === 'number' && Number.isFinite(size) && size >= minimum && size <= 64 ? size : fallback;
    return [key, {
      desktop: validSize(stored.desktop, desktop, 12),
      mobile: validSize(stored.mobile, mobile, key === 'input' || key === 'textarea' ? 16 : 12)
    }];
  })) as TypographySettings;
}
