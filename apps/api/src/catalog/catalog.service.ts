import { Inject, Injectable, NotFoundException, ConflictException, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AvatarStorageService } from '../social/avatar-storage.service';
import type { Prisma } from '../generated/prisma/client';
import type { CreateEpisodeDto, CreatePodcastDto, UpdatePodcastDto } from './catalog.dto';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { DEFAULT_TYPOGRAPHY_SETTINGS, normalizeTypographySettings } from './typography-settings';

const publicPodcastWhere = { status: 'PUBLISHED' as const, visibility: 'PUBLIC' as const, deletedAt: null };

export function validatePodcastRssXml(xml: string) {
  if (!XMLValidator.validate(xml)) return { valid:false, errors:['Malformed XML'] };
  const parser = new XMLParser({ ignoreAttributes:false, attributeNamePrefix:'@_', removeNSPrefix:true });
  const document = parser.parse(xml) as Record<string, unknown>;
  const rss = document.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  if (!rss || !channel) return { valid:false, errors:['Missing rss/channel elements'] };
  if (rss['@_version'] !== '2.0') return { valid:false, errors:['RSS version must be 2.0'] };
  const itemsValue = channel.item;
  const items = Array.isArray(itemsValue) ? itemsValue : itemsValue ? [itemsValue] : [];
  const errors:string[] = [];
  for (const item of items) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    if (!record.title) errors.push('Episode item missing title');
    if (!record.guid) errors.push('Episode item missing GUID');
    if (!record.pubDate) errors.push('Episode item missing pubDate');
    if (!record.enclosure) errors.push('Episode item missing enclosure');
  }
  return { valid:errors.length === 0, errors, itemCount:items.length };
}

@Injectable()
export class CatalogService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(AvatarStorageService) private readonly mediaStorage?: AvatarStorageService
  ) {}

  async uiNavigation() {
    const navigationDefaults = {
      guestMobile: ['home', 'explore', 'search', 'library'],
      memberMobile: ['home', 'search', 'community', 'studio', 'profile'],
      memberDesktop: ['home', 'explore', 'community', 'groups', 'messages', 'library', 'dashboard', 'studio', 'profile']
    };
    const componentDefaults = { globalPlayer: true, notifications: true, footer: true, globalSearch: true };
    const [navigationSetting, componentSetting, discoverySetting, sectionHeadingSetting] = await Promise.all([
      this.prisma.platformSetting.findUnique({ where: { key: 'ui.navigation' }, select: { value: true } }),
      this.prisma.platformSetting.findUnique({ where: { key: 'ui.components' }, select: { value: true } }),
      this.prisma.platformSetting.findUnique({ where: { key: 'ui.discoveryHero' }, select: { value: true } }),
      this.prisma.platformSetting.findUnique({ where: { key: 'ui.sectionHeading' }, select: { value: true } })
    ]);
    const readObject = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const navigation = readObject(navigationSetting?.value);
    const components = readObject(componentSetting?.value);
    const discovery = readObject(discoverySetting?.value);
    const sectionHeading = readObject(sectionHeadingSetting?.value);
    const sectionHeadingStyle = ['minimal', 'underline', 'glass', 'editorial', 'marker'].includes(String(sectionHeading.style)) ? String(sectionHeading.style) : 'minimal';
    const discoveryHero = { enabled: typeof discovery.enabled === 'boolean' ? discovery.enabled : true, slideCount: typeof discovery.slideCount === 'number' ? Math.max(1, Math.min(12, Math.floor(discovery.slideCount))) : 5, intervalMs: typeof discovery.intervalMs === 'number' ? Math.max(3000, Math.min(20000, Math.floor(discovery.intervalMs))) : 6000, selectedPodcastSlug: typeof discovery.selectedPodcastSlug === 'string' ? discovery.selectedPodcastSlug.slice(0, 120) : '' };
    const allowed = new Set(['home', 'explore', 'library', 'profile', 'community', 'groups', 'messages', 'dashboard', 'studio', 'search']);
    const clean = (input: unknown, fallback: string[]) => Array.isArray(input)
      ? [...new Set(input.filter((item): item is string => typeof item === 'string' && allowed.has(item)))].slice(0, 9)
      : fallback;
    return {
      navigation: {
        guestMobile: clean(navigation.guestMobile, navigationDefaults.guestMobile),
        memberMobile: clean(navigation.memberMobile, navigationDefaults.memberMobile),
        memberDesktop: clean(navigation.memberDesktop, navigationDefaults.memberDesktop)
      },
      discoveryHero,
      sectionHeadingStyle,
      components: {
        globalPlayer: typeof components.globalPlayer === 'boolean' ? components.globalPlayer : componentDefaults.globalPlayer,
        notifications: typeof components.notifications === 'boolean' ? components.notifications : componentDefaults.notifications,
        footer: typeof components.footer === 'boolean' ? components.footer : componentDefaults.footer,
        globalSearch: typeof components.globalSearch === 'boolean' ? components.globalSearch : componentDefaults.globalSearch
      }
    };
  }

  async typographySettings() {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: 'ui.typography' },
      select: { value: true }
    });
    return normalizeTypographySettings(setting?.value ?? DEFAULT_TYPOGRAPHY_SETTINGS);
  }

  /** تنظیمات عمومی ریل‌های قابل‌جایگذاری در صفحات به همراه محتوای منتشرشده. */
  async pageSections() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: 'ui.pageSections' }, select: { value: true } });
    const raw = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value) ? setting.value as Record<string, unknown> : {};
    const allowedPages = new Set(['home','explore','library','profile','community','groups','messages','dashboard','studio','search','podcasts','episodes','playlists','creators']);
    const readSection = (value: unknown, fallback: { enabled: boolean; pages: string[]; position: string }) => {
      const item = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
      const pages = Array.isArray(item.pages) ? [...new Set(item.pages.filter((page): page is string => typeof page === 'string' && allowedPages.has(page)))].slice(0, 14) : fallback.pages;
      const position = ['top','after-hero','bottom'].includes(String(item.position)) ? String(item.position) : fallback.position;
      return { enabled: typeof item.enabled === 'boolean' ? item.enabled : fallback.enabled, pages, position };
    };
    const ranking = readSection(raw.ranking, { enabled: true, pages: ['home'], position: 'after-hero' });
    const latest = readSection(raw.latest, { enabled: false, pages: ['home'], position: 'bottom' });
    const latestLimit = typeof raw.latestLimit === 'number' ? Math.max(4, Math.min(20, Math.floor(raw.latestLimit))) : 10;
    const latestIntervalMs = typeof raw.latestIntervalMs === 'number' ? Math.max(3000, Math.min(20000, Math.floor(raw.latestIntervalMs))) : 6000;
    const autoRotate = typeof raw.autoRotate === 'boolean' ? raw.autoRotate : false;
    const rawWidgets = raw.communityWidgets && typeof raw.communityWidgets === 'object' && !Array.isArray(raw.communityWidgets) ? raw.communityWidgets as Record<string, unknown> : {};
    const widgetRule = (key: string, defaults: { enabled: boolean; pages: string[]; position: string; limit: number; cardStyle: string }) => {
      const item = rawWidgets[key] && typeof rawWidgets[key] === 'object' && !Array.isArray(rawWidgets[key]) ? rawWidgets[key] as Record<string, unknown> : {};
      const pages = Array.isArray(item.pages) ? [...new Set(item.pages.filter((page): page is string => typeof page === 'string' && ['home','explore','community'].includes(page)))].slice(0, 3) : defaults.pages;
      const position = ['top','after-hero','bottom'].includes(String(item.position)) ? String(item.position) : defaults.position;
      const cardStyle = ['compact','comfortable','detailed'].includes(String(item.cardStyle)) ? String(item.cardStyle) : defaults.cardStyle;
      return { enabled: typeof item.enabled === 'boolean' ? item.enabled : defaults.enabled, pages, position, limit: typeof item.limit === 'number' ? Math.max(3, Math.min(20, Math.floor(item.limit))) : defaults.limit, cardStyle };
    };
    const communityWidgets = {
      onlineUsers: widgetRule('onlineUsers', { enabled: false, pages: ['community'], position: 'top', limit: 8, cardStyle: 'compact' }),
      activeUsers: widgetRule('activeUsers', { enabled: true, pages: ['explore'], position: 'bottom', limit: 8, cardStyle: 'compact' }),
      recentDiscussions: widgetRule('recentDiscussions', { enabled: true, pages: ['community'], position: 'bottom', limit: 6, cardStyle: 'comfortable' })
    };
    const [popularPodcasts, latestResult, onlineRows, activeRows, discussionRows] = await Promise.all([
      this.mostListenedPodcasts(10), this.latestEpisodes(1, latestLimit),
      communityWidgets.onlineUsers.enabled && communityWidgets.onlineUsers.pages.length ? this.prisma.accountSession.findMany({ where: { revokedAt: null, expiresAt: { gt: new Date() }, lastSeenAt: { gte: new Date(Date.now() - 5 * 60 * 1000) }, user: { is: { status: 'ACTIVE', deletedAt: null, profile: { is: { visibility: 'PUBLIC', showActivity: true } } } } }, orderBy: { lastSeenAt: 'desc' }, take: communityWidgets.onlineUsers.limit * 3, select: { lastSeenAt: true, user: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } }) : Promise.resolve([]),
      communityWidgets.activeUsers.enabled && communityWidgets.activeUsers.pages.length ? this.prisma.accountSession.findMany({ where: { lastSeenAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }, user: { is: { status: 'ACTIVE', deletedAt: null, profile: { is: { visibility: 'PUBLIC', showActivity: true } } } } }, orderBy: { lastSeenAt: 'desc' }, take: communityWidgets.activeUsers.limit * 3, select: { lastSeenAt: true, user: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } }) : Promise.resolve([]),
      communityWidgets.recentDiscussions.enabled && communityWidgets.recentDiscussions.pages.length ? this.prisma.episodeDiscussion.findMany({ where: { deletedAt: null, episode: { is: { status: 'PUBLISHED', podcast: { is: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } } }, author: { is: { status: 'ACTIVE', deletedAt: null, profile: { is: { visibility: 'PUBLIC', showActivity: true } } } } }, orderBy: { createdAt: 'desc' }, take: communityWidgets.recentDiscussions.limit, select: { id: true, title: true, body: true, createdAt: true, startSeconds: true, author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } }, episode: { select: { id: true, title: true, podcast: { select: { title: true, slug: true } } }, } } }) : Promise.resolve([])
    ]);
    const uniquePeople = (rows: typeof onlineRows, limit: number) => [...new Map(rows.filter((row) => row.user.profile?.handle).map((row) => [row.user.id, { ...row.user, lastSeenAt: row.lastSeenAt }] as const)).values()].slice(0, limit);
    const onlineUsers = uniquePeople(onlineRows, communityWidgets.onlineUsers.limit);
    const activeUsers = uniquePeople(activeRows, communityWidgets.activeUsers.limit);
    const recentDiscussions = discussionRows;
    return { settings: { ranking, latest, latestLimit, latestIntervalMs, autoRotate, communityWidgets }, popularPodcasts, latestEpisodes: latestResult.items, communityWidgets: { onlineUsers, activeUsers, recentDiscussions } };
  }

  /**
   * تنظیمات عمومی بیلبورد صفحه خانه به همراه محتوای قابل نمایش.
   * فقط پادکست‌های منتشرشده، عمومی و حذف‌نشده در خروجی عمومی قرار می‌گیرند.
   */
  async homeHero() {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: 'ui.homeHero' },
      select: { value: true }
    });
    const raw = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value)
      ? setting.value as Record<string, unknown>
      : {};
    const mode = raw.mode === 'classic' ? 'classic' : 'billboard';
    const featuredPodcastIds = Array.isArray(raw.featuredPodcastIds)
      ? [...new Set(raw.featuredPodcastIds.filter((id): id is string => typeof id === 'string' && id.length > 0))].slice(0, 10)
      : [];
    const settings = {
      mode,
      autoRotate: typeof raw.autoRotate === 'boolean' ? raw.autoRotate : true,
      billboardIntervalMs: typeof raw.billboardIntervalMs === 'number' ? Math.max(3000, Math.min(20000, Math.floor(raw.billboardIntervalMs))) : 6500,
      featuredPodcastIds,
      classicSlideCount: typeof raw.classicSlideCount === 'number' ? Math.max(1, Math.min(12, Math.floor(raw.classicSlideCount))) : 8,
      classicIntervalMs: typeof raw.classicIntervalMs === 'number' ? Math.max(3000, Math.min(20000, Math.floor(raw.classicIntervalMs))) : 6500,
      classicSelectedPodcastSlug: typeof raw.classicSelectedPodcastSlug === 'string' ? raw.classicSelectedPodcastSlug.slice(0, 120) : ''
    } as const;
    const [popularPodcasts, sponsoredRows, classicSelectedPodcast] = await Promise.all([
      this.mostListenedPodcasts(10),
      featuredPodcastIds.length
        ? this.prisma.podcast.findMany({
            where: { ...publicPodcastWhere, id: { in: featuredPodcastIds }, episodes: { some: { status: 'PUBLISHED', publishedAt: { lte: new Date() } } } },
            select: { id: true, title: true, slug: true, description: true, language: true, author: true, coverImageUrl: true, totalEpisodes: true, categories: { select: { category: { select: { name: true, slug: true } } } } }
          })
        : Promise.resolve([]),
      settings.classicSelectedPodcastSlug
        ? this.prisma.podcast.findFirst({
            where: { ...publicPodcastWhere, slug: settings.classicSelectedPodcastSlug, episodes: { some: { status: 'PUBLISHED', publishedAt: { lte: new Date() } } } },
            select: { id: true, title: true, slug: true, description: true, language: true, author: true, coverImageUrl: true, totalEpisodes: true, categories: { select: { category: { select: { name: true, slug: true } } } } }
          })
        : Promise.resolve(null)
    ]);
    const sponsoredById = new Map(sponsoredRows.map((podcast) => [podcast.id, podcast]));
    const sponsoredPodcasts = featuredPodcastIds.flatMap((id) => {
      const podcast = sponsoredById.get(id);
      return podcast ? [podcast] : [];
    });
    return { settings, popularPodcasts, sponsoredPodcasts, classicSelectedPodcast };
  }

  async searchAll(query: string) {
    // Normalize common Persian/Arabic keyboard variants and match every meaningful
    // token independently. This is intentionally tolerant of partial phrases.
    const normalized = query.trim().slice(0, 80)
      .replace(/[يى]/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/\u0640/g, '')
      .replace(/[\u064B-\u065F]/g, '')
      .replace(/\s+/g, ' ');
    const terms = [...new Set(normalized.split(' ').map((term) => term.trim()).filter((term) => term.length >= 2))].slice(0, 6);
    if (!terms.length) return { podcasts: [], episodes: [], users: [], groups: [] };

    const [podcasts, episodes, users, groups] = await Promise.all([
      this.prisma.podcast.findMany({
        where: {
          ...publicPodcastWhere,
          AND: terms.map((term) => ({ OR: [
            { title: { contains: term, mode: 'insensitive' as const } },
            { description: { contains: term, mode: 'insensitive' as const } },
            { author: { contains: term, mode: 'insensitive' as const } }
          ] }))
        },
        take: 12,
        orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }],
        select: { id: true, title: true, slug: true, author: true, coverImageUrl: true, totalEpisodes: true }
      }),
      this.prisma.episode.findMany({
        where: {
          status: 'PUBLISHED',
          publishedAt: { lte: new Date() },
          podcast: { is: { ...publicPodcastWhere, deletedAt: null } },
          AND: terms.map((term) => ({ OR: [
            { title: { contains: term, mode: 'insensitive' as const } },
            { description: { contains: term, mode: 'insensitive' as const } },
            { podcast: { is: { title: { contains: term, mode: 'insensitive' as const } } } }
          ] }))
        },
        take: 12,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        select: { id: true, title: true, podcast: { select: { title: true, slug: true } } }
      }),
      this.prisma.userProfile.findMany({
        where: {
          visibility: 'PUBLIC',
          handle: { not: null },
          user: { is: { status: 'ACTIVE', deletedAt: null } },
          AND: terms.map((term) => ({ OR: [
            { displayName: { contains: term, mode: 'insensitive' as const } },
            { handle: { contains: term.toLowerCase(), mode: 'insensitive' as const } }
          ] }))
        },
        take: 12,
        orderBy: { displayName: 'asc' },
        select: { userId: true, displayName: true, handle: true, avatarKey: true }
      }),
      this.prisma.communityGroup.findMany({
        where: {
          visibility: 'PUBLIC',
          archivedAt: null,
          AND: terms.map((term) => ({ OR: [
            { name: { contains: term, mode: 'insensitive' as const } },
            { description: { contains: term, mode: 'insensitive' as const } }
          ] }))
        },
        take: 12,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, slug: true, _count: { select: { members: { where: { status: 'ACTIVE' } } } } }
      })
    ]);
    return {
      podcasts,
      episodes,
      users: users.map((u) => ({ id: u.userId, displayName: u.displayName, handle: u.handle, avatarKey: u.avatarKey })),
      groups
    };
  }

  async listPodcasts(input: { q?: string; language?: string; category?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Math.min(100000, input.page ?? 1));
    const limit = Math.max(1, Math.min(50, input.limit ?? 20));
    const where = {
      ...publicPodcastWhere,
      ...(input.language ? { language: input.language } : {}),
      ...(input.q?.trim() ? { OR: [
        { title: { contains: input.q.trim().slice(0,100), mode: 'insensitive' as const } },
        { description: { contains: input.q.trim().slice(0,100), mode: 'insensitive' as const } },
        { author: { contains: input.q.trim().slice(0,100), mode: 'insensitive' as const } },
        { categories: { some: { category: { isActive:true, name: { contains: input.q.trim().slice(0,100), mode: 'insensitive' as const } } } } },
        { tags: { some: { tag: { name: { contains: input.q.trim().slice(0,100), mode: 'insensitive' as const } } } } }
      ] } : {}),
      ...(input.category ? { categories: { some: { category: { slug: input.category, isActive: true } } } } : {})
    };
    const [items,total] = await this.prisma.$transaction([
      this.prisma.podcast.findMany({
        where, skip: (page-1)*limit, take: limit, orderBy: [{ isFeatured:'desc' },{ publishedAt:'desc' }],
        select: { id:true,title:true,slug:true,description:true,language:true,author:true,coverImageUrl:true,isExplicit:true,isFeatured:true,totalEpisodes:true,publishedAt:true,
          categories: { select: { category: { select: { name:true,slug:true } } } } }
      }),
      this.prisma.podcast.count({ where })
    ]);
    return { items, pagination: { page, limit, total, pages: Math.ceil(total/limit) } };
  }

  async getPodcast(slug: string) {
    await this.promoteScheduledEpisodes();
    const podcast = await this.prisma.podcast.findFirst({
      where: { ...publicPodcastWhere, slug },
      select: { id:true,title:true,subtitle:true,slug:true,description:true,shortDescription:true,language:true,author:true,publisherName:true,contactEmail:true,copyrightNotice:true,websiteUrl:true,coverImageUrl:true,isExplicit:true,isFeatured:true,totalEpisodes:true,publishedAt:true,
        categories: { select: { category: { select: { name:true,slug:true } } } },
        creator: { select: { status:true, profile: { select: { displayName:true,handle:true,visibility:true } } } },
        episodes: { where: { status:'PUBLISHED', publishedAt:{lte:new Date()} }, orderBy: [{publishedAt:{sort:'desc',nulls:'last'}},{createdAt:'desc'}], take:100,
          select: { id:true,title:true,subtitle:true,slug:true,description:true,audioUrl:true,audioMimeType:true,audioFileSize:true,durationSeconds:true,imageUrl:true,episodeNumber:true,seasonNumber:true,episodeType:true,isExplicit:true,publishedAt:true } } }
    });
    if (!podcast) throw new NotFoundException('Podcast not found');
    const creatorProfile = podcast.creator?.profile;
    return {
      ...podcast,
      episodes: podcast.episodes.map((episode) => ({
        ...episode,
        audioFileSize: episode.audioFileSize === null ? null : Number(episode.audioFileSize)
      })),
      creator: podcast.creator?.status === 'ACTIVE' && creatorProfile?.visibility === 'PUBLIC' ? { profile: { displayName: creatorProfile.displayName, handle: creatorProfile.handle } } : null
    };
  }

  async getCreator(handle: string) {
    const creator = await this.prisma.user.findFirst({where:{profile:{is:{handle,visibility:'PUBLIC'}},status:'ACTIVE',deletedAt:null},select:{id:true,profile:{select:{displayName:true,handle:true,bio:true}},podcastsCreated:{where:publicPodcastWhere,orderBy:{publishedAt:'desc'},select:{id:true,title:true,slug:true,description:true,coverImageUrl:true,totalEpisodes:true,publishedAt:true}}}});
    if (!creator) throw new NotFoundException('Creator not found');
    return creator;
  }

  async searchEpisodes(query: string) {
    const q = query.trim().slice(0,100);
    if (q.length < 2) return { items: [] };
    const items = await this.prisma.episode.findMany({
      where: { status: 'PUBLISHED', publishedAt:{lte:new Date()}, podcast: { is: publicPodcastWhere }, OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { podcast: { is: { title: { contains: q, mode: 'insensitive' } } } },
        { podcast: { is: { author: { contains: q, mode: 'insensitive' } } } }
      ] }, take: 10, orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, title: true, slug: true, description: true, audioUrl: true, durationSeconds: true, imageUrl: true, publishedAt: true, podcast: { select: { title: true, slug: true, author: true, coverImageUrl: true } } }
    });
    return { items };
  }

  async getEpisodeWaveform(id: string) {
    const rows = await this.prisma.$queryRaw<Array<{ waveformPeaks: unknown; waveformAudioUrl: string | null; audioUrl: string | null; durationSeconds: number | null }>>`
      SELECT e."waveformPeaks", e."waveformAudioUrl", e."audioUrl", e."durationSeconds"
      FROM "episodes" e JOIN "podcasts" p ON p."id" = e."podcastId"
      WHERE e."id" = ${id} AND e."status" = 'PUBLISHED' AND p."status" = 'PUBLISHED'
        AND p."visibility" = 'PUBLIC' AND p."deletedAt" IS NULL LIMIT 1`;
    const row = rows[0];
    if (!row) throw new NotFoundException('Episode not found');
    if (!row.audioUrl) return { status: 'unavailable' as const, peaks: [], durationSeconds: row.durationSeconds };
    if (!Array.isArray(row.waveformPeaks) || row.waveformAudioUrl !== row.audioUrl) {
      return { status: 'pending' as const, peaks: [], durationSeconds: row.durationSeconds };
    }
    const peaks = row.waveformPeaks.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    return { status: peaks.length ? 'ready' as const : 'pending' as const, peaks, durationSeconds: row.durationSeconds };
  }

  async getEpisode(id: string) {
    await this.promoteScheduledEpisodes(id);
    const episode = await this.prisma.episode.findFirst({
      where: { id, status:'PUBLISHED', publishedAt:{lte:new Date()}, podcast: { is: publicPodcastWhere } },
      select: { id:true,title:true,subtitle:true,slug:true,description:true,author:true,websiteUrl:true,audioUrl:true,audioMimeType:true,audioFileSize:true,durationSeconds:true,imageUrl:true,
        episodeNumber:true,seasonNumber:true,episodeType:true,isExplicit:true,publishedAt:true,
        podcast:{select:{title:true,slug:true,coverImageUrl:true,author:true}} }
    });
    if (!episode) throw new NotFoundException('Episode not found');
    return {
      ...episode,
      audioFileSize: episode.audioFileSize === null ? null : Number(episode.audioFileSize)
    };
  }


  async latestEpisodes(page = 1, limit = 20) {
    const safePage = Math.max(1, Math.min(100000, page));
    const safeLimit = Math.max(1, Math.min(50, limit));
    const where = { status: 'PUBLISHED' as const, publishedAt:{lte:new Date()}, podcast: { is: publicPodcastWhere } };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.episode.findMany({ where, skip:(safePage-1)*safeLimit, take:safeLimit, orderBy:[{publishedAt:{sort:'desc',nulls:'last'}},{createdAt:'desc'}],
        select:{id:true,title:true,slug:true,description:true,durationSeconds:true,imageUrl:true,publishedAt:true,podcast:{select:{title:true,slug:true,coverImageUrl:true,author:true}}} }),
      this.prisma.episode.count({where})
    ]);
    return {items,pagination:{page:safePage,limit:safeLimit,total,pages:Math.ceil(total/safeLimit)}};
  }

  /** رتبه‌بندی واقعی پادکست‌ها بر اساس مجموع ثانیه‌های شنیده‌شده در ۳۰ روز اخیر. */
  async mostListenedPodcasts(limit = 10) {
    const safeLimit = Math.max(1, Math.min(10, Math.trunc(limit) || 10));
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const ranked = await this.prisma.$queryRaw<Array<{ podcastId: string }>>`
      SELECT e."podcastId" AS "podcastId"
      FROM "listening_history" AS lh
      INNER JOIN "episodes" AS e ON e."id" = lh."episodeId"
      INNER JOIN "podcasts" AS p ON p."id" = e."podcastId"
      WHERE lh."startedAt" >= ${since}
        AND lh."listenedSeconds" > 0
        AND e."status" = 'PUBLISHED'
        AND e."publishedAt" IS NOT NULL
        AND e."publishedAt" <= NOW()
        AND p."status" = 'PUBLISHED'
        AND p."visibility" = 'PUBLIC'
        AND p."deletedAt" IS NULL
      GROUP BY e."podcastId"
      ORDER BY SUM(lh."listenedSeconds") DESC, e."podcastId" ASC
      LIMIT ${safeLimit}
    `;
    if (!ranked.length) return [];
    const ids = ranked.map((row) => row.podcastId);
    const rows = await this.prisma.podcast.findMany({
      where: { ...publicPodcastWhere, id: { in: ids } },
      select: { id: true, title: true, slug: true, description: true, language: true, author: true, coverImageUrl: true, totalEpisodes: true, categories: { select: { category: { select: { name: true, slug: true } } } } }
    });
    const byId = new Map(rows.map((podcast) => [podcast.id, podcast]));
    return ids.flatMap((id) => {
      const podcast = byId.get(id);
      return podcast ? [podcast] : [];
    });
  }

  async popularPodcasts(limit = 8) {
    const safeLimit = Math.max(1, Math.min(20, Math.trunc(limit) || 8));
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const history = await this.prisma.listeningHistory.groupBy({ by: ['episodeId'], where: { startedAt: { gte: since }, episode: { is: { status: 'PUBLISHED', podcast: { is: publicPodcastWhere } } } }, _sum: { listenedSeconds: true }, _count: { _all: true }, orderBy: { _sum: { listenedSeconds: 'desc' } }, take: 500 });
    if (!history.length) return this.featuredPodcasts(safeLimit);
    const episodes = await this.prisma.episode.findMany({ where: { id: { in: history.map(row => row.episodeId) } }, select: { id: true, podcastId: true } });
    const episodePodcast = new Map<string, string>(episodes.map((episode): [string, string] => [episode.id, episode.podcastId]));
    const podcastByEpisode = new Map<string, { podcastId: string | undefined; seconds: number }>(history.map((row): [string, { podcastId: string | undefined; seconds: number }] => [row.episodeId, { podcastId: episodePodcast.get(row.episodeId), seconds: row._sum.listenedSeconds ?? 0 }]));
    const totals = new Map<string, number>();
    for (const row of history) { const item = podcastByEpisode.get(row.episodeId); if (item?.podcastId) totals.set(item.podcastId, (totals.get(item.podcastId) ?? 0) + item.seconds); }
    const rankedIds = [...totals.entries()].sort((a,b)=>b[1]-a[1]).slice(0,safeLimit).map(([id])=>id);
    if (!rankedIds.length) return this.featuredPodcasts(safeLimit);
    const rows = await this.prisma.podcast.findMany({ where: { ...publicPodcastWhere, id: { in: rankedIds } }, select: { id:true,title:true,slug:true,description:true,language:true,author:true,coverImageUrl:true,totalEpisodes:true,categories:{select:{category:{select:{name:true,slug:true}}}} } });
    const byId = new Map<string, (typeof rows)[number]>(rows.map((row): [string, (typeof rows)[number]] => [row.id,row]));
    const ranked = rankedIds.flatMap(id=>{const row=byId.get(id);return row?[row]:[]});
    if (ranked.length >= safeLimit) return ranked;
    const featured = await this.featuredPodcasts(safeLimit);
    const seen = new Set(ranked.map(row=>row.id));
    return [...ranked, ...featured.filter(row=>!seen.has(row.id))].slice(0,safeLimit);
  }

  async featuredPodcasts(limit = 8) {
    return this.prisma.podcast.findMany({where:{...publicPodcastWhere,isFeatured:true},orderBy:{publishedAt:'desc'},take:Math.max(1,Math.min(20,limit)),
      select:{id:true,title:true,slug:true,description:true,language:true,author:true,coverImageUrl:true,totalEpisodes:true,categories:{select:{category:{select:{name:true,slug:true}}}}}});
  }

  async trendingEpisodes(limit = 10) {
    const since = new Date(Date.now() - 30*24*60*60*1000);
    const ranked = await this.prisma.listeningHistory.groupBy({by:['episodeId'],where:{startedAt:{gte:since},episode:{is:{status:'PUBLISHED',podcast:{is:publicPodcastWhere}}}},_sum:{listenedSeconds:true},_count:{_all:true},orderBy:{_sum:{listenedSeconds:'desc'}},take:Math.max(1,Math.min(20,limit))});
    if (!ranked.length) return {items:[],basis:'insufficient_listening_data'};
    const episodes = await this.prisma.episode.findMany({where:{id:{in:ranked.map(x=>x.episodeId)}},select:{id:true,title:true,slug:true,durationSeconds:true,imageUrl:true,publishedAt:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}});
    const byId = new Map(episodes.map(x=>[x.id,x]));
    return {items:ranked.flatMap(x=>{const episode=byId.get(x.episodeId);return episode?[{...episode,listenedSeconds:x._sum.listenedSeconds??0,sessions:x._count._all}]:[]}),basis:'last_30_days_listening_history'};
  }


  async listOrganizationPodcasts(organizationId: string) {
    return this.prisma.podcast.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: [{ updatedAt: 'desc' }],
      select: { id:true,title:true,subtitle:true,slug:true,description:true,shortDescription:true,language:true,author:true,publisherName:true,contactEmail:true,copyrightNotice:true,websiteUrl:true,coverImageUrl:true,status:true,visibility:true,totalEpisodes:true,publishedAt:true,createdAt:true,updatedAt:true,
        _count: { select: { episodes: true } } }
    });
  }

  async listOrganizationEpisodes(organizationId: string, podcastId?: string) {
    const episodes = await this.prisma.episode.findMany({
      where: { podcast: { is: { organizationId, deletedAt: null } }, ...(podcastId ? { podcastId } : {}) },
      orderBy: [{ updatedAt: 'desc' }], take: 200,
      select: { id:true,podcastId:true,title:true,subtitle:true,slug:true,description:true,author:true,websiteUrl:true,episodeType:true,episodeNumber:true,seasonNumber:true,audioUrl:true,audioMimeType:true,audioFileSize:true,durationSeconds:true,imageUrl:true,status:true,publishedAt:true,scheduledAt:true,isExplicit:true,createdAt:true,updatedAt:true,
        podcast: { select: { title:true,slug:true } } }
    });
    return episodes.map((episode) => ({
      ...episode,
      audioFileSize: episode.audioFileSize === null ? null : Number(episode.audioFileSize)
    }));
  }

  async studioOverview(organizationId: string) {
    const podcasts = await this.prisma.podcast.findMany({ where:{ organizationId, deletedAt:null }, select:{ id:true,status:true } });
    const podcastIds = podcasts.map((podcast) => podcast.id);
    if (!podcastIds.length) return { podcasts:0,publishedPodcasts:0,episodes:0,publishedEpisodes:0,draftEpisodes:0,listeningSeconds30d:0,playbackEvents30d:0,distinctListeners30d:0,topEpisodes:[],metricsBasis:'persisted_listening_history_sessions_30m_window' };
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [episodes, recentEvents, listeners, top] = await Promise.all([
      this.prisma.episode.groupBy({ by:['status'], where:{ podcastId:{ in:podcastIds } }, _count:{ _all:true } }),
      this.prisma.listeningHistory.aggregate({ where:{ startedAt:{gte:since}, episode:{is:{podcastId:{in:podcastIds}}} }, _sum:{ listenedSeconds:true }, _count:{_all:true} }),
      this.prisma.listeningHistory.groupBy({ by:['userId'], where:{ startedAt:{gte:since}, episode:{is:{podcastId:{in:podcastIds}}} } }),
      this.prisma.listeningHistory.groupBy({ by:['episodeId'], where:{ startedAt:{gte:since}, episode:{is:{podcastId:{in:podcastIds}}} }, _sum:{listenedSeconds:true}, orderBy:{_sum:{listenedSeconds:'desc'}}, take:5 })
    ]);
    const episodeCounts = new Map(episodes.map((row) => [row.status, row._count._all]));
    const topIds = top.map((row) => row.episodeId);
    const topDetails = topIds.length ? await this.prisma.episode.findMany({ where:{id:{in:topIds}}, select:{id:true,title:true,podcast:{select:{title:true}}} }) : [];
    const detailById = new Map(topDetails.map((episode) => [episode.id,episode]));
    return {
      podcasts: podcasts.length,
      publishedPodcasts: podcasts.filter((podcast) => podcast.status === 'PUBLISHED').length,
      episodes: [...episodeCounts.values()].reduce((sum,count)=>sum+count,0),
      publishedEpisodes: episodeCounts.get('PUBLISHED') ?? 0,
      draftEpisodes: episodeCounts.get('DRAFT') ?? 0,
      listeningSeconds30d: recentEvents._sum.listenedSeconds ?? 0,
      playbackEvents30d: recentEvents._count._all,
      distinctListeners30d: listeners.length,
      topEpisodes: top.flatMap((row)=>{const detail=detailById.get(row.episodeId);return detail?[{id:detail.id,title:detail.title,podcastTitle:detail.podcast.title,listenedSeconds:row._sum.listenedSeconds??0}]:[]}),
      metricsBasis:'persisted_listening_history_sessions_30m_window'
    };
  }

  private async notifyCreatorFollowers(tx: Prisma.TransactionClient, podcastId: string, episodeId: string) {
    const podcast = await tx.podcast.findUnique({ where: { id: podcastId }, select: { createdByUserId: true, creator: { select: { profile: { select: { showActivity: true } } } } } });
    if (!podcast?.createdByUserId || podcast.creator?.profile?.showActivity === false) return;
    const followers = await tx.userFollow.findMany({ where: { followingId: podcast.createdByUserId }, select: { followerId: true } });
    if (!followers.length) return;
    await tx.notificationOutbox.createMany({ data: followers.map((row: { followerId: string }) => ({
      eventType: 'FOLLOWED_CREATOR_NEW_EPISODE', dedupeKey: `episode-published:${episodeId}:${row.followerId}`,
      payload: { recipientId: row.followerId, actorId: podcast.createdByUserId, type: 'FOLLOWED_CREATOR_NEW_EPISODE', entityType: 'episode', entityId: episodeId }
    })), skipDuplicates: true });
  }

  async updateEpisode(organizationId: string, episodeId: string, input: Partial<CreateEpisodeDto>) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.episode.findFirst({ where:{id:episodeId,podcast:{is:{organizationId,deletedAt:null}}}, select:{id:true,podcastId:true,status:true,audioUrl:true,scheduledAt:true,podcast:{select:{status:true,visibility:true}}} });
      if (!current) throw new NotFoundException('Episode not found');
      const nextAudioUrl = input.audioUrl !== undefined ? input.audioUrl : current.audioUrl;
      const nextStatus = input.status ?? current.status;
      if (['PUBLISHED','SCHEDULED'].includes(nextStatus) && !nextAudioUrl) throw new BadRequestException('An audio URL is required before publishing or scheduling an episode');
      if (['PUBLISHED','SCHEDULED'].includes(nextStatus) && typeof nextAudioUrl === 'string' && nextAudioUrl.startsWith('/api/v1/catalog/episodes/')) {
        const confirmed = await tx.podcastMediaUpload.findFirst({
          where:{podcastId:current.podcastId,episodeId,kind:'episode-audio',usedAt:{not:null},objectKey:{startsWith:`podcasts/${current.podcastId}/episode-audio/${episodeId}/`}},
          select:{id:true}
        });
        if (!confirmed) throw new BadRequestException('Episode audio must be confirmed by the server before it can be published');
      }
      if (['PUBLISHED','SCHEDULED'].includes(nextStatus) && (current.podcast.status !== 'PUBLISHED' || current.podcast.visibility !== 'PUBLIC')) {
        throw new BadRequestException('The podcast must be published and public before episodes can be published or scheduled');
      }
      if (nextStatus === 'SCHEDULED' && !input.scheduledAt && !current.scheduledAt) throw new BadRequestException('A publication date is required when scheduling an episode');
      const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : undefined;
      if (scheduledAt && Number.isNaN(scheduledAt.getTime())) throw new BadRequestException('Invalid scheduled publication date');
      if (scheduledAt && scheduledAt <= new Date()) throw new BadRequestException('Scheduled publication date must be in the future');
      const updated = await tx.episode.update({ where:{id:episodeId}, data:{
        ...(input.title !== undefined ? {title:input.title.trim()} : {}),
        ...(input.subtitle !== undefined ? {subtitle:input.subtitle.trim() || null} : {}),
        ...(input.description !== undefined ? {description:input.description} : {}),
        ...(input.author !== undefined ? {author:input.author.trim() || null} : {}),
        ...(input.websiteUrl !== undefined ? {websiteUrl:input.websiteUrl} : {}),
        ...(input.episodeType !== undefined ? {episodeType:input.episodeType} : {}),
        ...(input.episodeNumber !== undefined ? {episodeNumber:input.episodeNumber} : {}),
        ...(input.seasonNumber !== undefined ? {seasonNumber:input.seasonNumber} : {}),
        ...(input.audioUrl !== undefined ? {audioUrl:input.audioUrl} : {}),
        ...(input.audioMimeType !== undefined ? {audioMimeType:input.audioMimeType} : {}),
        ...(input.audioFileSize !== undefined ? {audioFileSize:BigInt(input.audioFileSize)} : {}),
        ...(input.durationSeconds !== undefined ? {durationSeconds:input.durationSeconds} : {}),
        ...(input.audioUrl !== undefined ? {sourceUpdatedAt:new Date()} : {}),
        ...(input.imageUrl !== undefined ? {imageUrl:input.imageUrl} : {}),
        ...(input.isExplicit !== undefined ? {isExplicit:input.isExplicit} : {}),
        ...(input.status !== undefined ? {
          status:input.status,
          publishedAt:input.status === 'PUBLISHED' ? new Date() : null,
          scheduledAt:input.status === 'SCHEDULED' && scheduledAt ? scheduledAt : null
        } : {})
      }, select:{id:true,title:true,slug:true,status:true,publishedAt:true,updatedAt:true} });
      if (current.status !== 'PUBLISHED' && nextStatus === 'PUBLISHED') { await tx.podcast.update({where:{id:current.podcastId},data:{totalEpisodes:{increment:1}}}); await this.notifyCreatorFollowers(tx, current.podcastId, episodeId); }
      if (current.status === 'PUBLISHED' && nextStatus !== 'PUBLISHED') await tx.podcast.update({where:{id:current.podcastId},data:{totalEpisodes:{decrement:1}}});
      return updated;
    });
  }

  async findPodcastCoverObject(slug: string) {
    const podcast = await this.prisma.podcast.findFirst({
      where: { ...publicPodcastWhere, slug },
      select: { id:true }
    });
    if (!podcast) return null;
    const upload = await this.prisma.podcastMediaUpload.findFirst({
      where: { podcastId:podcast.id, kind:'podcast-cover', usedAt:{not:null} },
      orderBy:{usedAt:'desc'}, select:{objectKey:true}
    });
    return upload?.objectKey ?? null;
  }

  async findEpisodeCoverObject(id: string) {
    const episode = await this.prisma.episode.findFirst({
      where:{id,status:'PUBLISHED',publishedAt:{lte:new Date()},podcast:{is:publicPodcastWhere}},
      select:{id:true}
    });
    if (!episode) return null;
    const upload = await this.prisma.podcastMediaUpload.findFirst({
      where:{episodeId:episode.id,kind:'episode-cover',usedAt:{not:null}},
      orderBy:{usedAt:'desc'},select:{objectKey:true}
    });
    return upload?.objectKey ?? null;
  }

  async findEpisodeAudioObject(id: string) {
    const episode = await this.prisma.episode.findFirst({
      where:{id,status:'PUBLISHED',publishedAt:{lte:new Date()},podcast:{is:publicPodcastWhere}},
      select:{id:true,audioUrl:true}
    });
    if (!episode) return null;
    const upload = await this.prisma.podcastMediaUpload.findFirst({
      where:{episodeId:episode.id,kind:'episode-audio',usedAt:{not:null}},
      orderBy:{usedAt:'desc'},select:{objectKey:true}
    });
    return upload?.objectKey ?? null;
  }

  private async promoteScheduledEpisodes(episodeId?: string) {
    const due = await this.prisma.episode.findMany({
      where:{
        status:'SCHEDULED',
        scheduledAt:{lte:new Date()},
        audioUrl:{not:null},
        podcast:{is:{status:'PUBLISHED',visibility:'PUBLIC',deletedAt:null}},
        ...(episodeId ? {id:episodeId} : {})
      },
      select:{id:true,podcastId:true,scheduledAt:true}
    });
    if (!due.length) return;
    await this.prisma.$transaction(async (tx) => {
      const counts = new Map<string, number>();
      for (const episode of due) {
        const promoted = await tx.episode.updateMany({
          where:{
            id:episode.id,status:'SCHEDULED',scheduledAt:{lte:new Date()},audioUrl:{not:null},
            podcast:{is:{status:'PUBLISHED',visibility:'PUBLIC',deletedAt:null}}
          },
          data:{status:'PUBLISHED',publishedAt:episode.scheduledAt ?? new Date(),scheduledAt:null}
        });
        if (promoted.count === 1) counts.set(episode.podcastId,(counts.get(episode.podcastId) ?? 0)+1);
      }
      for (const [podcastId, increment] of counts) {
        await tx.podcast.update({where:{id:podcastId},data:{totalEpisodes:{increment}}});
      }
    });
  }

  private absolutePublicUrl(url: string | null | undefined) {
    if (!url) return null;
    if (/^https?:\/\//i.test(url)) return url;
    const base = (process.env.PUBLIC_API_BASE_URL || process.env.API_BASE_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');
    try {
      if (url.startsWith('/')) {
        const parsedBase = new URL(base);
        return new URL(url, parsedBase.origin).toString();
      }
      return new URL(`/${url}`, `${base}/`).toString();
    } catch { return null; }
  }

  private xmlText(value: string | null | undefined) {
    return (value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }

  async generateRssFeed(slug: string) {
    await this.promoteScheduledEpisodes();
    const podcast = await this.prisma.podcast.findFirst({
      where:{...publicPodcastWhere,slug},
      select:{
        id:true,title:true,subtitle:true,slug:true,description:true,shortDescription:true,language:true,author:true,publisherName:true,
        contactEmail:true,copyrightNotice:true,websiteUrl:true,coverImageUrl:true,isExplicit:true,publishedAt:true,updatedAt:true,guid:true,
        categories:{select:{category:{select:{name:true}}}},
        episodes:{where:{status:'PUBLISHED',publishedAt:{lte:new Date()}},orderBy:[{publishedAt:'desc'}],take:500,
          select:{id:true,guid:true,title:true,subtitle:true,description:true,author:true,websiteUrl:true,episodeType:true,
            episodeNumber:true,seasonNumber:true,audioUrl:true,audioMimeType:true,audioFileSize:true,durationSeconds:true,imageUrl:true,
            isExplicit:true,publishedAt:true,updatedAt:true}}
      }
    });
    if (!podcast) throw new NotFoundException('Podcast feed not found');
    const now = new Date();
    const lastBuild = podcast.updatedAt > now ? now : podcast.updatedAt;
    const pubDate = podcast.publishedAt ?? podcast.updatedAt;
    const webBase = (process.env.PUBLIC_WEB_BASE_URL || process.env.WEB_ORIGIN || 'http://localhost:3000').split(',')[0]?.trim().replace(/\/$/, '') || 'http://localhost:3000';
    const link = `${webBase}/${podcast.language === 'en' ? 'en' : 'fa'}/podcasts/${encodeURIComponent(podcast.slug)}`;
    const publicBase = (process.env.PUBLIC_API_BASE_URL || process.env.API_BASE_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');
    const podcastImage = this.absolutePublicUrl(podcast.coverImageUrl) ?? (podcast.coverImageUrl?.startsWith('/') ? `${publicBase}${podcast.coverImageUrl}` : null);
    const feedUrl = `${publicBase}/feeds/${encodeURIComponent(podcast.slug)}.xml`;
    const category = podcast.categories[0]?.category.name;
    const escape = (value:string|null|undefined) => this.xmlText(value);
    const rss = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:podcast="https://podcastindex.org/namespace/1.0">',
      '  <channel>',
      `    <title>${escape(podcast.title)}</title>`,
      `    <link>${escape(link)}</link>`,
      `    <description>${escape(podcast.description ?? podcast.shortDescription ?? podcast.title)}</description>`,
      `    <language>${escape(podcast.language)}</language>`,
      podcast.copyrightNotice ? `    <copyright>${escape(podcast.copyrightNotice)}</copyright>` : '',
      podcast.contactEmail ? `    <managingEditor>${escape(podcast.contactEmail)}</managingEditor>` : '',
      podcast.contactEmail ? `    <webMaster>${escape(podcast.contactEmail)}</webMaster>` : '',
      `    <pubDate>${pubDate.toUTCString()}</pubDate>`,
      `    <lastBuildDate>${lastBuild.toUTCString()}</lastBuildDate>`,
      '    <generator>Castaminofen Podcast Publisher</generator>',
      podcastImage ? `    <image><url>${escape(podcastImage)}</url><title>${escape(podcast.title)}</title><link>${escape(link)}</link></image>` : '',
      `    <itunes:author>${escape(podcast.author ?? podcast.publisherName ?? '')}</itunes:author>`,
      `    <itunes:summary>${escape(podcast.shortDescription ?? podcast.description ?? podcast.title)}</itunes:summary>`,
      (podcast.publisherName || podcast.contactEmail) ? `    <itunes:owner>${podcast.publisherName ? `<itunes:name>${escape(podcast.publisherName)}</itunes:name>` : ''}${podcast.contactEmail ? `<itunes:email>${escape(podcast.contactEmail)}</itunes:email>` : ''}</itunes:owner>` : '',
      podcastImage ? `    <itunes:image href="${escape(podcastImage)}"/>` : '',
      category ? `    <itunes:category text="${escape(category)}"/>` : '',
      `    <itunes:explicit>${podcast.isExplicit ? 'true' : 'false'}</itunes:explicit>`,
      '    <itunes:type>episodic</itunes:type>',
      `    <podcast:guid>${escape(podcast.guid ?? `urn:castaminofen:podcast:${podcast.id}`)}</podcast:guid>`,
      `    <atom:link xmlns:atom="http://www.w3.org/2005/Atom" href="${escape(feedUrl)}" rel="self" type="application/rss+xml"/>`
    ];
    for (const episode of podcast.episodes) {
      if (!episode.audioUrl) continue;
      const audioUrl = this.absolutePublicUrl(episode.audioUrl);
      if (!audioUrl) continue;
      if (!episode.audioMimeType || !episode.audioFileSize || episode.audioFileSize <= 0) continue;
      const episodeImage = this.absolutePublicUrl(episode.imageUrl);
      const itemDescription = escape(episode.description ?? episode.subtitle ?? episode.title);
      rss.push(
        '    <item>',
        `      <title>${escape(episode.title)}</title>`,
        `      <description>${itemDescription}</description>`,
        `      <guid isPermaLink="false">${escape(episode.guid)}</guid>`,
        `      <pubDate>${(episode.publishedAt ?? now).toUTCString()}</pubDate>`,
        `      <enclosure url="${escape(audioUrl)}" type="${escape(episode.audioMimeType ?? 'application/octet-stream')}" length="${episode.audioFileSize?.toString() ?? '0'}"/>`,
        `      <itunes:author>${escape(episode.author ?? podcast.author ?? '')}</itunes:author>`,
        episode.durationSeconds !== null ? `      <itunes:duration>${episode.durationSeconds}</itunes:duration>` : '',
        episode.episodeNumber !== null ? `      <itunes:episode>${episode.episodeNumber}</itunes:episode>` : '',
        episode.seasonNumber !== null ? `      <itunes:season>${episode.seasonNumber}</itunes:season>` : '',
        `      <itunes:episodeType>${escape(['FULL','TRAILER','BONUS'].includes(episode.episodeType || '') ? (episode.episodeType || 'FULL').toLowerCase() : 'full')}</itunes:episodeType>`,
        `      <itunes:explicit>${episode.isExplicit ? 'true' : 'false'}</itunes:explicit>`,
        episodeImage ? `      <itunes:image href="${escape(episodeImage)}"/>` : '',
        episode.description ? `      <content:encoded><![CDATA[${episode.description.replace(/]]>/g,']]]]><![CDATA[>')}]]></content:encoded>` : '',
        episode.websiteUrl ? `      <link>${escape(episode.websiteUrl)}</link>` : '',
        '    </item>'
      );
    }
    rss.push('  </channel>','</rss>');
    const xml = rss.filter(Boolean).join('\n');
    const validation = validatePodcastRssXml(xml);
    if (!validation.valid) throw new Error(`Generated RSS XML is invalid: ${validation.errors.join('; ')}`);
    return { xml, lastBuildDate:lastBuild.toUTCString(), podcastId:podcast.id };
  }

  async validateRssFeed(organizationId: string, podcastId: string) {
    const podcast = await this.prisma.podcast.findFirst({
      where:{id:podcastId,organizationId,deletedAt:null},
      select:{slug:true,status:true,visibility:true,title:true,coverImageUrl:true,episodes:{where:{status:'PUBLISHED',publishedAt:{lte:new Date()}},select:{id:true,audioUrl:true,audioMimeType:true,audioFileSize:true,guid:true,title:true}}}
    });
    if (!podcast) throw new NotFoundException('Podcast not found');
    const errors:string[] = [];
    const warnings:string[] = [];
    if (podcast.status !== 'PUBLISHED') errors.push('Podcast is not published');
    if (podcast.visibility !== 'PUBLIC') errors.push('Podcast is not public');
    if (!podcast.title.trim()) errors.push('Podcast title is missing');
    if (!podcast.coverImageUrl) warnings.push('Podcast artwork is missing');
    for (const episode of podcast.episodes) {
      if (!episode.audioUrl) errors.push(`Episode "${episode.title}" has no audio`);
      if (!episode.audioMimeType) errors.push(`Episode "${episode.title}" has no audio MIME type`);
      if (!episode.audioFileSize) errors.push(`Episode "${episode.title}" has no exact audio file size`);
      if (!episode.guid) errors.push(`Episode "${episode.title}" has no stable GUID`);
    }
    let xmlValid = false;
    try {
      const generated = await this.generateRssFeed(podcast.slug);
      xmlValid = validatePodcastRssXml(generated.xml).valid;
      if (!xmlValid) errors.push('Generated RSS XML failed structural validation');
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'RSS XML generation failed');
    }
    return {
      valid:errors.length === 0,
      rssUrl:`/api/v1/feeds/${podcast.slug}.xml`,
      publishedEpisodeCount:podcast.episodes.length,
      lastValidatedAt:new Date(),
      xmlValid,
      warnings,
      errors
    };
  }

  async deleteEpisode(organizationId: string, episodeId: string) {
    let podcastId: string | null = null;
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.episode.findFirst({where:{id:episodeId,podcast:{is:{organizationId,deletedAt:null}}},select:{id:true,podcastId:true,status:true}});
      if (!current) throw new NotFoundException('Episode not found');
      podcastId = current.podcastId;
      await tx.episode.delete({where:{id:episodeId}});
      if (current.status === 'PUBLISHED') await tx.podcast.update({where:{id:current.podcastId},data:{totalEpisodes:{decrement:1}}});
    });
    if (this.mediaStorage && podcastId) await this.mediaStorage.cleanupEpisodeMedia(podcastId,episodeId);
    return {deleted:true};
  }

  async createEpisode(organizationId: string, podcastId: string, input: CreateEpisodeDto) {
    return this.prisma.$transaction(async (tx) => {
      const podcast = await tx.podcast.findFirst({ where:{id:podcastId,organizationId,deletedAt:null}, select:{id:true,status:true,visibility:true} });
      if (!podcast) throw new NotFoundException('Podcast not found');
      const duplicate = await tx.episode.findUnique({ where:{podcastId_slug:{podcastId,slug:input.slug}}, select:{id:true} });
      if (duplicate) throw new ConflictException('Episode slug already exists in this podcast');
      const status = input.status ?? 'DRAFT';
      if (['PUBLISHED','SCHEDULED'].includes(status) && !input.audioUrl) throw new BadRequestException('An audio URL is required before publishing or scheduling an episode');
      if (['PUBLISHED','SCHEDULED'].includes(status) && (podcast.status !== 'PUBLISHED' || podcast.visibility !== 'PUBLIC')) {
        throw new BadRequestException('The podcast must be published and public before episodes can be published or scheduled');
      }
      const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
      if (scheduledAt && Number.isNaN(scheduledAt.getTime())) throw new BadRequestException('Invalid scheduled publication date');
      if (status === 'SCHEDULED' && (!scheduledAt || scheduledAt <= new Date())) throw new BadRequestException('A future scheduled publication date is required');
      const created = await tx.episode.create({ data:{
        podcastId, guid:`urn:castaminofen:creator:${podcastId}:${input.slug}`, title:input.title.trim(), slug:input.slug,
        ...(input.subtitle !== undefined ? {subtitle:input.subtitle.trim() || null} : {}),
        ...(input.description !== undefined ? {description:input.description} : {}),
        ...(input.author !== undefined ? {author:input.author.trim() || null} : {}),
        ...(input.websiteUrl !== undefined ? {websiteUrl:input.websiteUrl} : {}),
        ...(input.episodeType !== undefined ? {episodeType:input.episodeType} : {}),
        ...(input.episodeNumber !== undefined ? {episodeNumber:input.episodeNumber} : {}),
        ...(input.seasonNumber !== undefined ? {seasonNumber:input.seasonNumber} : {}),
        ...(input.audioUrl !== undefined ? {audioUrl:input.audioUrl} : {}),
        ...(input.audioMimeType !== undefined ? {audioMimeType:input.audioMimeType} : {}),
        ...(input.audioFileSize !== undefined ? {audioFileSize:BigInt(input.audioFileSize)} : {}),
        ...(input.durationSeconds !== undefined ? {durationSeconds:input.durationSeconds} : {}),
        ...(input.imageUrl !== undefined ? {imageUrl:input.imageUrl} : {}),
        ...(input.audioUrl !== undefined ? {sourceUpdatedAt:new Date()} : {}),
        isExplicit:input.isExplicit ?? false, status,
        ...(status === 'PUBLISHED' ? {publishedAt:new Date()} : {}),
        ...(status === 'SCHEDULED' ? {scheduledAt} : {})
      }, select:{id:true,title:true,slug:true,status:true,createdAt:true} });
      if (created.status === 'PUBLISHED') {
        await tx.podcast.update({where:{id:podcastId},data:{totalEpisodes:{increment:1}}});
        await this.notifyCreatorFollowers(tx, podcastId, created.id);
      }
      return created;
    });
  }

  async listCategories() {
    return this.prisma.category.findMany({ where: { isActive:true }, orderBy: [{sortOrder:'asc'},{name:'asc'}],
      select: { id:true,name:true,slug:true,description:true,parentId:true,_count:{select:{podcasts:true}} } });
  }

  async createForOrganization(organizationId: string, userId: string, input: CreatePodcastDto) {
    const existing = await this.prisma.podcast.findUnique({ where:{slug:input.slug}, select:{id:true} });
    if (existing) throw new ConflictException('Podcast slug already exists');
    return this.prisma.podcast.create({ data: {
      organizationId, createdByUserId:userId, title:input.title.trim(), slug:input.slug,
      ...(input.subtitle !== undefined ? {subtitle:input.subtitle.trim() || null} : {}),
      ...(input.description !== undefined ? {description:input.description} : {}),
      ...(input.shortDescription !== undefined ? {shortDescription:input.shortDescription.trim() || null} : {}),
      language:input.language ?? 'fa',
      ...(input.author !== undefined ? {author:input.author} : {}),
      ...(input.publisherName !== undefined ? {publisherName:input.publisherName.trim() || null} : {}),
      ...(input.contactEmail !== undefined ? {contactEmail:input.contactEmail.trim() || null} : {}),
      ...(input.copyrightNotice !== undefined ? {copyrightNotice:input.copyrightNotice.trim() || null} : {}),
      ...(input.websiteUrl !== undefined ? {websiteUrl:input.websiteUrl} : {}),
      ...(input.coverImageUrl !== undefined ? {coverImageUrl:input.coverImageUrl} : {}),
      isExplicit:input.isExplicit ?? false
    }, select:{id:true,title:true,slug:true,status:true,createdAt:true} });
  }

  async updateForOrganization(organizationId: string, podcastId: string, input: UpdatePodcastDto) {
    const existing = await this.prisma.podcast.findFirst({ where:{id:podcastId,organizationId,deletedAt:null}, select:{id:true} });
    if (!existing) throw new NotFoundException('Podcast not found');
    return this.prisma.podcast.update({ where:{id:podcastId}, data:{
      ...(input.title !== undefined ? {title:input.title.trim()} : {}),
      ...(input.subtitle !== undefined ? {subtitle:input.subtitle.trim() || null} : {}),
      ...(input.description !== undefined ? {description:input.description} : {}),
      ...(input.shortDescription !== undefined ? {shortDescription:input.shortDescription.trim() || null} : {}),
      ...(input.language !== undefined ? {language:input.language} : {}),
      ...(input.author !== undefined ? {author:input.author} : {}),
      ...(input.publisherName !== undefined ? {publisherName:input.publisherName.trim() || null} : {}),
      ...(input.contactEmail !== undefined ? {contactEmail:input.contactEmail.trim() || null} : {}),
      ...(input.copyrightNotice !== undefined ? {copyrightNotice:input.copyrightNotice.trim() || null} : {}),
      ...(input.websiteUrl !== undefined ? {websiteUrl:input.websiteUrl} : {}),
      ...(input.coverImageUrl !== undefined ? {coverImageUrl:input.coverImageUrl} : {}),
      ...(input.isExplicit !== undefined ? {isExplicit:input.isExplicit} : {}),
      ...(input.status !== undefined ? {status:input.status, publishedAt:input.status === 'PUBLISHED' ? new Date() : null} : {})
    }, select:{id:true,title:true,slug:true,status:true,updatedAt:true} });
  }
}
