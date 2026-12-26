import { BadRequestException } from '@nestjs/common';

const defaults = {
  body: { desktop: 14, mobile: 14 },
  secondary: { desktop: 13, mobile: 13 },
  muted: { desktop: 12, mobile: 12 },
  heading1: { desktop: 44, mobile: 36 },
  heading2: { desktop: 28, mobile: 24 },
  heading3: { desktop: 22, mobile: 20 },
  heading4: { desktop: 18, mobile: 18 },
  heading5: { desktop: 16, mobile: 16 },
  heading6: { desktop: 14, mobile: 14 },
  button: { desktop: 14, mobile: 14 },
  menu: { desktop: 13, mobile: 13 },
  submenu: { desktop: 12, mobile: 12 },
  formLabel: { desktop: 13, mobile: 13 },
  placeholder: { desktop: 13, mobile: 13 },
  input: { desktop: 14, mobile: 16 },
  textarea: { desktop: 14, mobile: 16 },
  card: { desktop: 14, mobile: 14 },
  cardTitle: { desktop: 18, mobile: 17 },
  cardDescription: { desktop: 13, mobile: 13 },
  discussionTitle: { desktop: 18, mobile: 17 },
  post: { desktop: 15, mobile: 15 },
  comment: { desktop: 14, mobile: 14 },
  profileInfo: { desktop: 13, mobile: 13 },
  contentTitle: { desktop: 32, mobile: 25 },
  contentDescription: { desktop: 16, mobile: 15 },
  playerControl: { desktop: 13, mobile: 13 },
  notification: { desktop: 13, mobile: 13 },
  tooltip: { desktop: 12, mobile: 12 },
  adminTable: { desktop: 13, mobile: 13 },
  adminForm: { desktop: 13, mobile: 14 },
  adminPanel: { desktop: 14, mobile: 14 },
  footer: { desktop: 12, mobile: 12 }
} as const satisfies Record<string, { desktop: number; mobile: number }>;

export type TypographyToken = keyof typeof defaults;
export type TypographySettings = Record<TypographyToken, { desktop: number; mobile: number }>;

export const DEFAULT_TYPOGRAPHY_SETTINGS = defaults as TypographySettings;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function normalizeTypographySettings(value: unknown): TypographySettings {
  const record = isRecord(value) ? value : {};
  return Object.fromEntries(Object.entries(defaults).map(([token, fallback]) => {
    const stored = isRecord(record[token]) ? record[token] : {};
    const validSize = (size: unknown, fallbackSize: number, minimum: number) =>
      typeof size === 'number' && Number.isFinite(size) && size >= minimum && size <= 64
        ? size
        : fallbackSize;
    return [token, {
      desktop: validSize(stored.desktop, fallback.desktop, 12),
      mobile: validSize(stored.mobile, fallback.mobile, (token === 'input' || token === 'textarea') ? 16 : 12)
    }];
  })) as TypographySettings;
}

export function validateTypographySettings(value: unknown): TypographySettings {
  if (!isRecord(value)) throw new BadRequestException('Typography settings must be an object');
  const tokenNames = Object.keys(defaults);
  if (Object.keys(value).some((token) => !tokenNames.includes(token))) {
    throw new BadRequestException('Unsupported typography token');
  }

  const result = {} as TypographySettings;
  for (const token of tokenNames as TypographyToken[]) {
    const scale = value[token];
    if (!isRecord(scale) || Object.keys(scale).some((key) => key !== 'desktop' && key !== 'mobile')) {
      throw new BadRequestException(`Invalid typography scale for ${token}`);
    }
    for (const device of ['desktop', 'mobile'] as const) {
      const size = scale[device];
      const minimum = (token === 'input' || token === 'textarea') && device === 'mobile' ? 16 : 12;
      if (typeof size !== 'number' || !Number.isFinite(size) || size < minimum || size > 64) {
        throw new BadRequestException(`Typography size for ${token}.${device} must be between ${minimum} and 64 pixels`);
      }
    }
    if (typeof scale.desktop !== 'number' || typeof scale.mobile !== 'number') {
      throw new BadRequestException(`Both desktop and mobile sizes are required for ${token}`);
    }
    result[token] = { desktop: scale.desktop, mobile: scale.mobile };
  }
  return result;
}
