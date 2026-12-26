import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export type SocialFeatureKey =
  | 'comments' | 'replies' | 'likes' | 'reactions' | 'ratings' | 'reviews' | 'sharing'
  | 'bookmarks' | 'favorites' | 'reports' | 'follow' | 'mentions' | 'activity' | 'presence'
  | 'public_profiles' | 'messaging' | 'group_conversations' | 'message_files' | 'message_images'
  | 'voice_messages' | 'messaging_notifications' | 'read_receipts' | 'groups'
  | 'group_membership' | 'group_posts' | 'group_discussions' | 'discussion_replies'
  | 'group_likes' | 'group_invites' | 'group_management' | 'group_rules' | 'group_reports'
  | 'social_feed' | 'friend_activity' | 'group_activity' | 'social_recommendations'
  | 'activity_notifications' | 'recent_activity' | 'notifications';

export type SocialFeatureStatus = {
  key: SocialFeatureKey;
  settingKey: string;
  enabled: boolean;
  dependencies: string[];
  titleFa: string;
  titleEn: string;
  unavailable: { titleFa: string; titleEn: string; descriptionFa: string; descriptionEn: string; show: boolean };
  updatedAt: string | null;
  updatedBy: string | null;
};

const DEFAULT_UNAVAILABLE = {
  titleFa: 'بخش موقتاً در دسترس نیست',
  titleEn: 'Temporarily unavailable',
  descriptionFa: 'از اینکه همراه ما هستید سپاسگزاریم. این بخش در حال حاضر موقتاً در دسترس نیست. برای بهبود خدمات، دسترسی به آن تا اطلاع ثانوی غیرفعال شده است. از شکیبایی شما سپاسگزاریم.',
  descriptionEn: 'Thank you for being with us. This section is temporarily unavailable. Access has been disabled until further notice while we improve the service. Thank you for your patience.',
  show: true
};

export const SOCIAL_FEATURE_DEPENDENCIES: Record<SocialFeatureKey, SocialFeatureKey[]> = {
  comments: [], replies: ['comments'], likes: [], reactions: [], ratings: [], reviews: [], sharing: [],
  bookmarks: [], favorites: [], reports: [], follow: [], mentions: ['messaging'], activity: [],
  presence: [], public_profiles: [], messaging: [], group_conversations: ['messaging'],
  message_files: ['messaging'], message_images: ['messaging'], voice_messages: ['messaging'],
  messaging_notifications: ['messaging', 'notifications'], read_receipts: ['messaging'], groups: [],
  group_membership: ['groups'], group_posts: ['groups', 'group_membership'],
  group_discussions: ['groups'], discussion_replies: ['group_discussions'],
  group_likes: ['group_discussions'], group_invites: ['groups'], group_management: ['groups'],
  group_rules: ['groups'], group_reports: ['groups'], social_feed: [],
  friend_activity: ['social_feed'], group_activity: ['social_feed', 'groups'],
  social_recommendations: ['social_feed'], activity_notifications: ['notifications'],
  recent_activity: ['social_feed'], notifications: []
};

const FEATURE_TITLES: Record<SocialFeatureKey, [string, string]> = {
  comments: ['ثبت نظر', 'Comments'], replies: ['پاسخ به نظر', 'Replies'], likes: ['لایک محتوا', 'Likes'],
  reactions: ['واکنش‌ها', 'Reactions'], ratings: ['امتیازدهی', 'Ratings'], reviews: ['نقد و بررسی', 'Reviews'],
  sharing: ['اشتراک‌گذاری داخلی', 'Internal sharing'], bookmarks: ['ذخیره محتوا', 'Bookmarks'],
  favorites: ['علاقه‌مندی‌ها', 'Favorites'], reports: ['گزارش محتوای نامناسب', 'Content reports'],
  follow: ['دنبال کردن کاربران', 'Follow users'], mentions: ['منشن کاربران', 'Mentions'],
  activity: ['فعالیت کاربران', 'User activity'], presence: ['وضعیت آنلاین', 'Online presence'],
  public_profiles: ['پروفایل عمومی', 'Public profiles'], messaging: ['پیام خصوصی', 'Private messaging'],
  group_conversations: ['گفتگوی گروهی', 'Group conversations'], message_files: ['ارسال فایل', 'File sending'],
  message_images: ['ارسال تصویر', 'Image sending'], voice_messages: ['پیام صوتی', 'Voice messages'],
  messaging_notifications: ['اعلان پیام جدید', 'Message notifications'], read_receipts: ['خوانده شدن پیام', 'Read receipts'],
  groups: ['ایجاد و مدیریت گروه', 'Groups'], group_membership: ['عضویت در گروه', 'Group membership'],
  group_posts: ['ارسال مطلب در گروه', 'Group posts'], group_discussions: ['بحث‌های گروهی', 'Group discussions'],
  discussion_replies: ['پاسخ به بحث', 'Discussion replies'], group_likes: ['لایک بحث', 'Discussion likes'],
  group_invites: ['دعوت کاربران', 'Group invites'], group_management: ['مدیریت اعضا', 'Member management'],
  group_rules: ['مدیریت قوانین گروه', 'Group rules'], group_reports: ['گزارش گروه', 'Group reports'],
  social_feed: ['فید اجتماعی', 'Social feed'], friend_activity: ['فعالیت دوستان', 'Friend activity'],
  group_activity: ['فعالیت گروه‌ها', 'Group activity'], social_recommendations: ['محتوای پیشنهادی اجتماعی', 'Social recommendations'],
  activity_notifications: ['اعلان فعالیت‌های کاربران', 'Activity notifications'], recent_activity: ['آخرین فعالیت‌ها', 'Recent activity'],
  notifications: ['اعلان‌ها', 'Notifications']
};

@Injectable()
export class SocialFeatureService {
  private cache = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private settingKey(key: SocialFeatureKey | 'master'): string {
    return key === 'master' ? 'social.interactions.enabled' : `social.${key}.enabled`;
  }

  async getRaw(key: SocialFeatureKey | 'master'): Promise<{ enabled: boolean; updatedAt: string | null; updatedBy: string | null }> {
    const settingKey = this.settingKey(key);
    const now = Date.now();
    const cached = this.cache.get(settingKey);
    if (cached && cached.expiresAt > now) return cached.value as { enabled: boolean; updatedAt: string | null; updatedBy: string | null };
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: settingKey } });
    const enabled = key === 'master' ? setting?.value !== false : setting?.value !== false;
    const value = { enabled, updatedAt: setting?.updatedAt?.toISOString() ?? null, updatedBy: setting?.updatedBy ?? null };
    this.cache.set(settingKey, { value, expiresAt: now + 10_000 });
    return value;
  }

  invalidate(key?: SocialFeatureKey | 'master'): void {
    if (key) this.cache.delete(this.settingKey(key));
    else this.cache.clear();
  }

  async isEnabled(key: SocialFeatureKey): Promise<boolean> {
    const master = await this.getRaw('master');
    if (!master.enabled) return false;
    const own = await this.getRaw(key);
    if (!own.enabled) return false;
    for (const dependency of SOCIAL_FEATURE_DEPENDENCIES[key]) {
      if (!(await this.isEnabled(dependency))) return false;
    }
    return true;
  }

  assertEnabled(key: SocialFeatureKey): Promise<void> {
    return this.isEnabled(key).then((enabled) => {
      if (enabled) return;
      throw new HttpException({
        code: 'FEATURE_DISABLED',
        message: 'این قابلیت در حال حاضر غیرفعال است.',
        feature: key
      }, HttpStatus.SERVICE_UNAVAILABLE);
    });
  }

  async status(key: SocialFeatureKey): Promise<SocialFeatureStatus> {
    const [raw, unavailableSetting] = await Promise.all([
      this.getRaw(key),
      this.prisma.platformSetting.findUnique({ where: { key: `social.${key}.unavailable` } })
    ]);
    const titles = FEATURE_TITLES[key];
    const custom = unavailableSetting?.value && typeof unavailableSetting.value === 'object' && !Array.isArray(unavailableSetting.value)
      ? unavailableSetting.value as Partial<typeof DEFAULT_UNAVAILABLE>
      : {};
    return {
      key,
      settingKey: `social.${key}.enabled`,
      enabled: await this.isEnabled(key),
      dependencies: SOCIAL_FEATURE_DEPENDENCIES[key].map((item) => `social.${item}.enabled`),
      titleFa: titles[0],
      titleEn: titles[1],
      unavailable: {
        titleFa: typeof custom.titleFa === 'string' ? custom.titleFa : DEFAULT_UNAVAILABLE.titleFa,
        titleEn: typeof custom.titleEn === 'string' ? custom.titleEn : DEFAULT_UNAVAILABLE.titleEn,
        descriptionFa: typeof custom.descriptionFa === 'string' ? custom.descriptionFa : DEFAULT_UNAVAILABLE.descriptionFa,
        descriptionEn: typeof custom.descriptionEn === 'string' ? custom.descriptionEn : DEFAULT_UNAVAILABLE.descriptionEn,
        show: typeof custom.show === 'boolean' ? custom.show : true
      },
      updatedAt: raw.updatedAt,
      updatedBy: raw.updatedBy
    };
  }

  async allStatus(): Promise<{ master: { enabled: boolean; updatedAt: string | null; updatedBy: string | null }; features: SocialFeatureStatus[] }> {
    const keys = Object.keys(FEATURE_TITLES) as SocialFeatureKey[];
    return { master: await this.getRaw('master'), features: await Promise.all(keys.map((key) => this.status(key))) };
  }

  async publicStatus(): Promise<{ masterEnabled: boolean; features: Record<string, { enabled: boolean; unavailable: SocialFeatureStatus['unavailable'] }> }> {
    const all = await this.allStatus();
    return {
      masterEnabled: all.master.enabled,
      features: Object.fromEntries(all.features.map((item) => [item.key, { enabled: item.enabled, unavailable: item.unavailable }]))
    };
  }
}
