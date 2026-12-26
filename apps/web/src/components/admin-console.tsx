'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, BadgeCheck, ShieldAlert, Users } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { ProfileEditor } from '@/components/profile-editor';
import { Pagination } from '@castaminofen/ui';
import { useTranslations } from 'next-intl';
import { PersianPodcastDiscoveryCenter } from '@/components/persian-podcast-discovery-center';
import { TypographySettingsPanel } from '@/components/typography-settings-panel';
import { defaultTypographySettings, normalizeTypographySettings, type TypographySettings } from '@/lib/typography';

type Locale = 'fa' | 'en';
type Section = 'overview' | 'discovery' | 'users' | 'podcastAccounts' | 'podcasts' | 'episodes' | 'reports' | 'audit' | 'account' | 'navigation' | 'appearance' | 'social';
type SocialFeatureStatus = { key: string; settingKey: string; enabled: boolean; dependencies: string[]; titleFa: string; titleEn: string; unavailable: { titleFa: string; titleEn: string; descriptionFa: string; descriptionEn: string; show: boolean }; updatedAt: string | null; updatedBy: string | null };
type NavigationSettings = { guestMobile: string[]; memberMobile: string[]; memberDesktop: string[] };
type ComponentSettings = { globalPlayer: boolean; notifications: boolean; footer: boolean; globalSearch: boolean };
type DiscoveryHeroSettings = { enabled: boolean; slideCount: number; intervalMs: number; selectedPodcastSlug: string };
type HomeHeroSettings = { mode: 'billboard' | 'classic'; autoRotate: boolean; billboardIntervalMs: number; featuredPodcastIds: string[]; classicSlideCount: number; classicIntervalMs: number; classicSelectedPodcastSlug: string };
type AdminPodcastOption = { id: string; title: string; slug: string; coverImageUrl: string | null; author: string | null };
const DEFAULT_DISCOVERY_HERO: DiscoveryHeroSettings = { enabled: true, slideCount: 5, intervalMs: 6000, selectedPodcastSlug: '' };
const DEFAULT_HOME_HERO: HomeHeroSettings = { mode: 'billboard', autoRotate: true, billboardIntervalMs: 6500, featuredPodcastIds: [], classicSlideCount: 8, classicIntervalMs: 6500, classicSelectedPodcastSlug: '' };
const DEFAULT_NAVIGATION: NavigationSettings = { guestMobile: ['home','explore','search','library'], memberMobile: ['home','search','community','studio','profile'], memberDesktop: ['home','explore','community','groups','messages','library','dashboard','studio','profile'] };
const DEFAULT_COMPONENTS: ComponentSettings = { globalPlayer: true, notifications: true, footer: true, globalSearch: true };
const COMPONENT_ITEMS: [keyof ComponentSettings,string,string][] = [['globalPlayer','پلیر سراسری','Global player'],['notifications','اعلان‌ها','Notifications'],['footer','پاورقی','Footer'],['globalSearch','جست‌وجوی سراسری','Global search']];
const NAV_ITEMS: [string,string,string][] = [['home','خانه','Home'],['explore','کاوش','Explore'],['library','کتابخانه','Library'],['profile','پروفایل','Profile'],['community','جامعه','Community'],['groups','گروه‌ها','Groups'],['messages','پیام‌ها','Messages'],['dashboard','داشبورد','Dashboard'],['studio','استودیو','Studio'],['search','جستجو','Search']];
type AdminIdentity = { id: string; email: string; profile: { displayName: string; handle: string | null } | null; roles: string[]; canManageAppearance: boolean };
type SectionHeadingStyle = 'minimal' | 'underline' | 'glass' | 'editorial' | 'marker';
type PageSectionRule = { enabled: boolean; pages: string[]; position: 'top' | 'after-hero' | 'bottom' };
type CommunityWidgetRule = { enabled: boolean; pages: string[]; position: 'top' | 'after-hero' | 'bottom'; limit: number; cardStyle: 'compact' | 'comfortable' | 'detailed' };
type PageSectionSettings = { ranking: PageSectionRule; latest: PageSectionRule; latestLimit: number; latestIntervalMs: number; autoRotate: boolean; communityWidgets: { onlineUsers: CommunityWidgetRule; activeUsers: CommunityWidgetRule; recentDiscussions: CommunityWidgetRule } };
const PAGE_SECTION_PAGES: [string,string,string][] = [['home','خانه','Home'],['explore','کاوش','Explore'],['library','کتابخانه','Library'],['profile','پروفایل','Profile'],['community','جامعه','Community'],['groups','گروه‌ها','Groups'],['messages','پیام‌ها','Messages'],['dashboard','داشبورد','Dashboard'],['studio','استودیو','Studio'],['search','جستجو','Search'],['podcasts','صفحات پادکست','Podcast pages'],['episodes','صفحات قسمت‌ها','Episode pages'],['playlists','فهرست‌های پخش','Playlist pages'],['creators','صفحات سازندگان','Creator pages']];
const DEFAULT_PAGE_SECTIONS: PageSectionSettings = { ranking: { enabled: true, pages: ['home'], position: 'after-hero' }, latest: { enabled: false, pages: ['home'], position: 'bottom' }, latestLimit: 10, latestIntervalMs: 6000, autoRotate: false, communityWidgets: { onlineUsers: { enabled: false, pages: ['community'], position: 'top', limit: 8, cardStyle: 'compact' }, activeUsers: { enabled: true, pages: ['explore'], position: 'bottom', limit: 8, cardStyle: 'compact' }, recentDiscussions: { enabled: true, pages: ['community'], position: 'bottom', limit: 6, cardStyle: 'comfortable' } } };
type AppearanceAccess = { userIds: string[]; users: { id: string; email: string; profile: { displayName: string } | null }[] };
type Overview = { counts: { users: number; activeUsers: number; podcasts: number; publishedPodcasts: number; episodes: number; publishedEpisodes: number; pendingReports: number; organizations: number }; recentUsers: { id: string; email: string; status: string; createdAt: string; profile?: { displayName: string } | null }[] };
type UserRow = { id: string; email: string; status: string; createdAt: string; profile?: { displayName: string; handle: string | null } | null };
type PodcastAccountRow = { id: string; email: string; status: string; profile?: { displayName: string; handle: string | null } | null; podcastsCreated: { id: string; title: string; slug: string }[] };
type PodcastRow = { id: string; title: string; slug: string; status: string; isFeatured: boolean; _count: { episodes: number } };
type EpisodeRow = { id: string; title: string; status: string; podcast: { id: string; title: string } };
type ReportRow = { id: string; targetType: string; targetId: string; reason: string; details: string | null; status: string; createdAt: string; reporter: { email: string; profile?: { displayName: string } | null }; conversationContext?: { participants: {id:string;displayName:string}[]; messages: {id:string;senderId:string;body:string;createdAt:string}[] } };

export function AdminConsole({ locale }: { locale: Locale }) {
  const t = useTranslations('adminConsole');
  const fa = locale === 'fa';
  const ready = useAuthStore((state) => state.initialized);
  const user = useAuthStore((state) => state.user);
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [identityLoading, setIdentityLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [section, setSection] = useState<Section>('overview');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [podcastAccounts, setPodcastAccounts] = useState<PodcastAccountRow[]>([]);
  const [podcasts, setPodcasts] = useState<PodcastRow[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [audit, setAudit] = useState<Record<string, unknown>[]>([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [pageInfo, setPageInfo] = useState({ page: 1, pageSize: 25, total: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [navigationSettings, setNavigationSettings] = useState<NavigationSettings>(DEFAULT_NAVIGATION);
  const [componentSettings, setComponentSettings] = useState<ComponentSettings>(DEFAULT_COMPONENTS);
  const [discoveryHeroSettings, setDiscoveryHeroSettings] = useState<DiscoveryHeroSettings>(DEFAULT_DISCOVERY_HERO);
  const [homeHeroSettings, setHomeHeroSettings] = useState<HomeHeroSettings>(DEFAULT_HOME_HERO);
  const [homeHeroPodcastOptions, setHomeHeroPodcastOptions] = useState<AdminPodcastOption[]>([]);
  const [homeHeroPodcastSearch, setHomeHeroPodcastSearch] = useState('');
  const [sectionHeadingStyle, setSectionHeadingStyle] = useState<SectionHeadingStyle>('minimal');
  const [pageSectionSettings, setPageSectionSettings] = useState<PageSectionSettings>(DEFAULT_PAGE_SECTIONS);
  const [typographySettings, setTypographySettings] = useState<TypographySettings>(defaultTypographySettings);
  const [savedTypographySettings, setSavedTypographySettings] = useState<TypographySettings>(defaultTypographySettings);
  const [appearanceAccess, setAppearanceAccess] = useState<AppearanceAccess>({ userIds: [], users: [] });
  const [appearanceUserSearch, setAppearanceUserSearch] = useState('');
  const [navigationSaving, setNavigationSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [socialFeatures, setSocialFeatures] = useState<{ master: { enabled: boolean; updatedAt: string | null; updatedBy: string | null }; features: SocialFeatureStatus[] }>({ master: { enabled: true, updatedAt: null, updatedBy: null }, features: [] });

  useEffect(() => {
    if (!ready) return;
    if (!user) { setIdentity(null); setIdentityLoading(false); return; }
    let active = true;
    setIdentityLoading(true);
    setForbidden(false);
    authenticatedRequest<AdminIdentity>('/admin/me')
      .then((result) => {
        if (!active) return;
        setIdentity(result);
        const elevated = result.roles.some((role) => role === 'SUPER_ADMIN' || role === 'PLATFORM_ADMIN');
        setSection(elevated ? 'overview' : result.canManageAppearance ? 'appearance' : 'reports');
      })
      .catch((cause: unknown) => {
        if (!active) return;
        const status = (cause as { status?: number } | null)?.status;
        if (status === 403) setForbidden(true);
        else setError(cause instanceof Error ? cause.message : 'Unable to verify administrator access');
      })
      .finally(() => { if (active) setIdentityLoading(false); });
    return () => { active = false; };
  }, [ready, user?.id]);

  const load = useCallback(async () => {
    setError('');
    try {
      if (section === 'overview') setOverview(await authenticatedRequest<Overview>('/admin/overview'));
      if (section === 'users') {
        const result = await authenticatedRequest<{ items: UserRow[]; page: number; pageSize: number; total: number }>(`/admin/users?page=${page}&q=${encodeURIComponent(query)}`);
        setUsers(result.items); setPageInfo({ page: result.page, pageSize: result.pageSize, total: result.total });
      }
      if (section === 'podcastAccounts') {
        const result = await authenticatedRequest<{ items: PodcastAccountRow[]; page: number; pageSize: number; total: number }>(`/admin/podcast-accounts?page=${page}&q=${encodeURIComponent(query)}`);
        setPodcastAccounts(result.items); setPageInfo({ page: result.page, pageSize: result.pageSize, total: result.total });
      }
      if (section === 'podcasts') {
        const result = await authenticatedRequest<{ items: PodcastRow[]; page: number; pageSize: number; total: number }>(`/admin/podcasts?page=${page}${statusFilter ? `&status=${encodeURIComponent(statusFilter)}` : ''}`);
        setPodcasts(result.items); setPageInfo({ page: result.page, pageSize: result.pageSize, total: result.total });
      }
      if (section === 'episodes') {
        const result = await authenticatedRequest<{ items: EpisodeRow[]; page: number; pageSize: number; total: number }>(`/admin/episodes?page=${page}${statusFilter ? `&status=${encodeURIComponent(statusFilter)}` : ''}`);
        setEpisodes(result.items); setPageInfo({ page: result.page, pageSize: result.pageSize, total: result.total });
      }
      if (section === 'reports') {
        const result = await authenticatedRequest<{ items: ReportRow[]; page: number; pageSize: number; total: number }>(`/admin/reports?page=${page}${statusFilter ? `&status=${encodeURIComponent(statusFilter)}` : ''}`);
        setReports(result.items); setPageInfo({ page: result.page, pageSize: result.pageSize, total: result.total });
      }
      if (section === 'audit') {
        const result = await authenticatedRequest<{ items: Record<string, unknown>[]; page: number; pageSize: number; total: number }>(`/admin/audit-logs?page=${page}`);
        setAudit(result.items); setPageInfo({ page: result.page, pageSize: result.pageSize, total: result.total });
      }
      if (section === 'social') {
        setSocialFeatures(await authenticatedRequest<typeof socialFeatures>('/admin/social/features'));
      }
      if (section === 'navigation') {
        const [settings, podcastOptions] = await Promise.all([
          authenticatedRequest<{ key: string; value: unknown }[]>('/admin/settings'),
          authenticatedRequest<AdminPodcastOption[]>('/admin/podcasts/options').catch(() => [])
        ]);
        setHomeHeroPodcastOptions(podcastOptions);
        const saved = settings.find((item) => item.key === 'ui.navigation')?.value;
        const savedComponents = settings.find((item) => item.key === 'ui.components')?.value;
        const savedHero = settings.find((item) => item.key === 'ui.discoveryHero')?.value;
        const savedHomeHero = settings.find((item) => item.key === 'ui.homeHero')?.value;
        if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
          const value = saved as Partial<NavigationSettings>;
          setNavigationSettings({ guestMobile: Array.isArray(value.guestMobile) ? value.guestMobile : DEFAULT_NAVIGATION.guestMobile, memberMobile: Array.isArray(value.memberMobile) ? value.memberMobile : DEFAULT_NAVIGATION.memberMobile, memberDesktop: Array.isArray(value.memberDesktop) ? value.memberDesktop : DEFAULT_NAVIGATION.memberDesktop });
        } else setNavigationSettings(DEFAULT_NAVIGATION);
        if (savedComponents && typeof savedComponents === 'object' && !Array.isArray(savedComponents)) setComponentSettings({ ...DEFAULT_COMPONENTS, ...(savedComponents as Partial<ComponentSettings>) });
        else setComponentSettings(DEFAULT_COMPONENTS);
        if (savedHero && typeof savedHero === 'object' && !Array.isArray(savedHero)) setDiscoveryHeroSettings({ ...DEFAULT_DISCOVERY_HERO, ...(savedHero as Partial<DiscoveryHeroSettings>) });
        else setDiscoveryHeroSettings(DEFAULT_DISCOVERY_HERO);
        if (savedHomeHero && typeof savedHomeHero === 'object' && !Array.isArray(savedHomeHero)) {
          const value = savedHomeHero as Partial<HomeHeroSettings>;
          setHomeHeroSettings({
            mode: value.mode === 'classic' ? 'classic' : 'billboard',
            autoRotate: typeof value.autoRotate === 'boolean' ? value.autoRotate : DEFAULT_HOME_HERO.autoRotate,
            billboardIntervalMs: typeof value.billboardIntervalMs === 'number' ? Math.max(3000, Math.min(20000, Math.floor(value.billboardIntervalMs))) : DEFAULT_HOME_HERO.billboardIntervalMs,
            featuredPodcastIds: Array.isArray(value.featuredPodcastIds) ? [...new Set(value.featuredPodcastIds.filter((id): id is string => typeof id === 'string' && id.length > 0))].slice(0, 10) : [],
            classicSlideCount: typeof value.classicSlideCount === 'number' ? Math.max(1, Math.min(12, Math.floor(value.classicSlideCount))) : DEFAULT_HOME_HERO.classicSlideCount,
            classicIntervalMs: typeof value.classicIntervalMs === 'number' ? Math.max(3000, Math.min(20000, Math.floor(value.classicIntervalMs))) : DEFAULT_HOME_HERO.classicIntervalMs,
            classicSelectedPodcastSlug: typeof value.classicSelectedPodcastSlug === 'string' ? value.classicSelectedPodcastSlug.slice(0, 120) : ''
          });
        } else setHomeHeroSettings(DEFAULT_HOME_HERO);
      }
      if (section === 'appearance') {
        const [settings, pageSectionsResponse] = await Promise.all([
          authenticatedRequest<{ key: string; value: unknown }[]>('/admin/settings'),
          fetch(`${(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '')}/catalog/page-sections`, { cache: 'no-store' }).then((response) => response.ok ? response.json() : null).catch(() => null)
        ]);
        const pageSections = pageSectionsResponse?.data?.settings as Partial<PageSectionSettings> | undefined;
        if (pageSections) setPageSectionSettings({
          ranking: { ...DEFAULT_PAGE_SECTIONS.ranking, ...(pageSections.ranking ?? {}), pages: Array.isArray(pageSections.ranking?.pages) ? pageSections.ranking.pages : DEFAULT_PAGE_SECTIONS.ranking.pages },
          latest: { ...DEFAULT_PAGE_SECTIONS.latest, ...(pageSections.latest ?? {}), pages: Array.isArray(pageSections.latest?.pages) ? pageSections.latest.pages : DEFAULT_PAGE_SECTIONS.latest.pages },
          latestLimit: typeof pageSections.latestLimit === 'number' ? pageSections.latestLimit : DEFAULT_PAGE_SECTIONS.latestLimit,
          latestIntervalMs: typeof pageSections.latestIntervalMs === 'number' ? pageSections.latestIntervalMs : DEFAULT_PAGE_SECTIONS.latestIntervalMs,
          autoRotate: typeof pageSections.autoRotate === 'boolean' ? pageSections.autoRotate : DEFAULT_PAGE_SECTIONS.autoRotate,
          communityWidgets: {
            onlineUsers: { ...DEFAULT_PAGE_SECTIONS.communityWidgets.onlineUsers, ...(pageSections.communityWidgets?.onlineUsers ?? {}), pages: Array.isArray(pageSections.communityWidgets?.onlineUsers?.pages) ? pageSections.communityWidgets.onlineUsers.pages : DEFAULT_PAGE_SECTIONS.communityWidgets.onlineUsers.pages },
            activeUsers: { ...DEFAULT_PAGE_SECTIONS.communityWidgets.activeUsers, ...(pageSections.communityWidgets?.activeUsers ?? {}), pages: Array.isArray(pageSections.communityWidgets?.activeUsers?.pages) ? pageSections.communityWidgets.activeUsers.pages : DEFAULT_PAGE_SECTIONS.communityWidgets.activeUsers.pages },
            recentDiscussions: { ...DEFAULT_PAGE_SECTIONS.communityWidgets.recentDiscussions, ...(pageSections.communityWidgets?.recentDiscussions ?? {}), pages: Array.isArray(pageSections.communityWidgets?.recentDiscussions?.pages) ? pageSections.communityWidgets.recentDiscussions.pages : DEFAULT_PAGE_SECTIONS.communityWidgets.recentDiscussions.pages }
          }
        });
        else setPageSectionSettings(DEFAULT_PAGE_SECTIONS);
        const savedStyle = settings.find((item) => item.key === 'ui.sectionHeading')?.value;
        const savedTypography = normalizeTypographySettings(settings.find((item) => item.key === 'ui.typography')?.value);
        setTypographySettings(savedTypography);
        setSavedTypographySettings(savedTypography);
        if (savedStyle && typeof savedStyle === 'object' && !Array.isArray(savedStyle) && 'style' in savedStyle) {
          const candidate = (savedStyle as { style?: unknown }).style;
          setSectionHeadingStyle(['minimal', 'underline', 'glass', 'editorial', 'marker'].includes(String(candidate)) ? candidate as SectionHeadingStyle : 'minimal');
        } else setSectionHeadingStyle('minimal');
        if (identity?.roles.some((role) => role === 'SUPER_ADMIN' || role === 'PLATFORM_ADMIN')) {
          setAppearanceAccess(await authenticatedRequest<AppearanceAccess>('/admin/section-heading/access'));
        }
      }
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : (t('unableToLoadAdministration')));
    }
  }, [section, query, page, statusFilter, fa, identity?.roles]);

  useEffect(() => { if (identity) void load(); }, [identity?.id, identity?.roles.join(','), load]);

  async function action(key: string, operation: () => Promise<unknown>) {
    setBusy(key);
    setError('');
    try { await operation(); await load(); }
    catch (cause: unknown) { setError(cause instanceof Error ? cause.message : (t('theActionFailed'))); }
    finally { setBusy(''); }
  }

  async function saveSocialFeature(feature: SocialFeatureStatus, enabled: boolean, unavailable?: SocialFeatureStatus['unavailable']) {
    if (!enabled) {
      const confirmed = window.confirm(fa
        ? `غیرفعال‌سازی «${feature.titleFa}» تأیید شود؟`
        : `Disable "${feature.titleEn}"?`);
      if (!confirmed) return;
    }
    setBusy(feature.settingKey);
    setError('');
    try {
      const result = await authenticatedRequest<{ master: typeof socialFeatures.master; features: SocialFeatureStatus[] }>('/admin/social/features', {
        method: 'PATCH',
        body: JSON.stringify({ key: feature.settingKey, enabled, confirm: true, unavailable: unavailable ?? feature.unavailable })
      });
      setSocialFeatures(result);
      setNotice(fa ? 'تنظیمات قابلیت اجتماعی ذخیره شد.' : 'Social feature settings saved.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : (fa ? 'ذخیره تنظیمات انجام نشد.' : 'Could not save settings.'));
    } finally {
      setBusy('');
    }
  }

  async function saveSocialMaster(enabled: boolean) {
    if (!enabled && !window.confirm(fa ? 'غیرفعال‌سازی همه تعاملات اجتماعی تأیید شود؟' : 'Disable all social interactions?')) return;
    setBusy('social.master');
    setError('');
    try {
      const result = await authenticatedRequest<typeof socialFeatures>('/admin/social/features', {
        method: 'PATCH',
        body: JSON.stringify({ key: 'social.interactions.enabled', enabled, confirm: true })
      });
      setSocialFeatures(result);
      setNotice(fa ? 'کلید اصلی تعاملات اجتماعی ذخیره شد.' : 'Social master switch saved.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : (fa ? 'ذخیره تنظیمات انجام نشد.' : 'Could not save settings.'));
    } finally {
      setBusy('');
    }
  }

  function toggleNavigationItem(group: keyof NavigationSettings, id: string) {
    setNavigationSettings((current) => {
      const list = current[group];
      return { ...current, [group]: list.includes(id) ? list.filter((item) => item !== id) : [...list, id] };
    });
  }

  async function saveNavigationSettings() {
    setNavigationSaving(true);
    setError('');
    setNotice('');
    try {
      await authenticatedRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify({ key: 'ui.navigation', value: navigationSettings }) });
      await authenticatedRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify({ key: 'ui.components', value: componentSettings }) });
      await authenticatedRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify({ key: 'ui.discoveryHero', value: discoveryHeroSettings }) });
      await authenticatedRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify({ key: 'ui.homeHero', value: homeHeroSettings }) });
      setNotice(t('navigationSettingsSavedRefresh'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (t('couldNotSaveNavigation')));
    } finally { setNavigationSaving(false); }
  }

  function togglePageForSection(sectionKey: 'ranking' | 'latest', pageKey: string) {
    setPageSectionSettings((current) => {
      const section = current[sectionKey];
      const pages = section.pages.includes(pageKey) ? section.pages.filter((page) => page !== pageKey) : [...section.pages, pageKey];
      const position = section.position === 'after-hero' && pages.some((page) => page !== 'home') ? 'top' : section.position;
      return { ...current, [sectionKey]: { ...section, pages, position } };
    });
  }

  function toggleCommunityWidgetPage(widgetKey: keyof PageSectionSettings['communityWidgets'], pageKey: string) {
    setPageSectionSettings((current) => {
      const widget = current.communityWidgets[widgetKey];
      const pages = widget.pages.includes(pageKey) ? widget.pages.filter((page) => page !== pageKey) : [...widget.pages, pageKey];
      const position = widget.position === 'after-hero' && pages.some((page) => page !== 'home') ? 'top' : widget.position;
      return { ...current, communityWidgets: { ...current.communityWidgets, [widgetKey]: { ...widget, pages, position } } };
    });
  }

  async function saveAppearanceSettings() {
    setNavigationSaving(true); setError(''); setNotice('');
    try {
      await authenticatedRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify({ key: 'ui.sectionHeading', value: { style: sectionHeadingStyle } }) });
      await authenticatedRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify({ key: 'ui.pageSections', value: pageSectionSettings }) });
      await authenticatedRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify({ key: 'ui.typography', value: typographySettings }) });
      window.dispatchEvent(new CustomEvent('castaminofen:section-heading-style', { detail: sectionHeadingStyle }));
      window.dispatchEvent(new CustomEvent('castaminofen:typography-settings', { detail: typographySettings }));
      setSavedTypographySettings(typographySettings);
      setNotice(fa ? 'تنظیمات ظاهری و تایپوگرافی ذخیره شد.' : 'Appearance and typography settings saved.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : (fa ? 'ذخیره تنظیمات انجام نشد.' : 'Could not save appearance settings.')); }
    finally { setNavigationSaving(false); }
  }

  async function saveAppearanceAccess(nextUserIds: string[]) {
    setNavigationSaving(true); setError(''); setNotice('');
    try {
      const result = await authenticatedRequest<{ userIds: string[] }>('/admin/section-heading/access', { method: 'PATCH', body: JSON.stringify({ userIds: nextUserIds }) });
      setAppearanceAccess((current) => ({ ...current, userIds: result.userIds }));
      setNotice(fa ? 'دسترسی کاربران ذخیره شد.' : 'User access updated.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : (fa ? 'ذخیره دسترسی انجام نشد.' : 'Could not update access.')); }
    finally { setNavigationSaving(false); }
  }

  async function editPodcastAccount(item: PodcastAccountRow) {
    const displayName = window.prompt(fa ? 'نام حساب پادکست' : 'Podcast account name', item.profile?.displayName ?? item.podcastsCreated[0]?.title ?? '');
    if (displayName === null) return;
    const email = window.prompt(fa ? 'ایمیل حساب پادکست' : 'Podcast account email', item.email);
    if (email === null) return;
    const password = window.prompt(fa ? 'رمز جدید (حداقل ۸ کاراکتر؛ خالی بماند تا تغییر نکند)' : 'New password (minimum 8 characters; leave blank to keep current)');
    if (password === null) return;
    const body: { displayName: string; email: string; password?: string } = { displayName: displayName.trim(), email: email.trim() };
    if (password.trim()) body.password = password;
    await action(item.id, () => authenticatedRequest(`/admin/podcast-accounts/${item.id}`, { method: 'PATCH', body: JSON.stringify(body) }));
  }

  const elevated = identity?.roles.some((role) => role === 'SUPER_ADMIN' || role === 'PLATFORM_ADMIN') ?? false;
  const navigation = useMemo(() => {
    const all: [Section, string][] = [
      ['overview', 'nav_overview'], ['social', fa ? 'مدیریت تعاملات اجتماعی' : 'Social interactions'], ['discovery', 'nav_discovery'], ['users', 'nav_users'], ['podcastAccounts', 'nav_podcast_accounts'], ['podcasts', 'nav_podcasts'], ['episodes', 'nav_episodes'], ['reports', 'nav_reports'], ['audit', 'nav_audit'], ['navigation', 'nav_navigation'], ['appearance', 'nav_appearance'], ['account', 'nav_account']
    ];
    if (!elevated && identity?.canManageAppearance) return all.filter(([key]) => ['appearance', 'account'].includes(key));
    return all.filter(([key]) => (elevated || !['overview', 'discovery', 'users', 'podcastAccounts', 'audit', 'navigation', 'appearance'].includes(key)) && (key !== 'navigation' || identity?.roles.includes('SUPER_ADMIN')) && (key !== 'appearance' || identity?.canManageAppearance));
  }, [elevated, identity?.roles, identity?.canManageAppearance]);

  if (!ready || identityLoading) return <main className="admin-page"><div className="admin-loading"><span/>{t('verifyingSecureAdministratorAcce')}</div></main>;
  if (!user) return <main className="admin-page"><h1>{t('adminConsole')}</h1><p>{t('signInToContinue')}</p><Link className="listener-action" href={`/${locale}/login`}>{t('signIn')}</Link></main>;
  if (forbidden) return <main className="admin-page" dir={fa ? 'rtl' : 'ltr'}><section className="admin-access-denied"><span><ShieldAlert size={28}/></span><h1>{t('administratorAccessRequired')}</h1><p>{t('thisAccountDoesNot')}</p><Link className="listener-action" href={`/${locale}/dashboard`}>{t('returnToDashboard')}</Link></section></main>;

  return <main className="admin-page" dir={fa ? 'rtl' : 'ltr'}>
    <header className="admin-header"><div><span className="admin-kicker">CASTAMINOFEN / CONTROL CENTER</span><h1>{t('platformControlCenter')}</h1><p>{t('overseeMembersContentCommunity')}</p><div className="admin-identity-line"><BadgeCheck size={15}/><strong>{identity?.profile?.displayName || identity?.email}</strong><span>{identity?.roles.join(' · ')}</span></div></div><Link href={`/${locale}/dashboard`}>{t('backToDashboard')} <ArrowUpRight size={14}/></Link></header>
    <nav className="admin-nav" aria-label={t('administrationSections')}>{navigation.map(([key, labelKey]) => <button type="button" key={key} className={section === key ? 'active' : ''} aria-current={section === key ? 'page' : undefined} onClick={() => { setSection(key); setPage(1); setStatusFilter(''); }}>{t(labelKey)}</button>)}</nav>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {notice && <p className="admin-success" role="status">{notice}</p>}

    {section === 'overview' && <>
      {overview && <div className="admin-stats">{([[overview.counts.users, t('users')], [overview.counts.activeUsers, t('activeUsers')], [overview.counts.podcasts, t('podcasts')], [overview.counts.publishedEpisodes, t('publishedEpisodes')], [overview.counts.pendingReports, t('openReports')], [overview.counts.organizations, t('creatorTeams')]] as [number, string][]).map(([number, label]) => <article key={label}><strong>{number.toLocaleString(fa ? 'fa-IR' : 'en-US')}</strong><span>{label}</span></article>)}</div>}
      <section className="admin-panel"><div className="admin-panel-title"><div><span className="admin-kicker">PLATFORM ACTIVITY</span><h2>{t('recentlyJoinedUsers')}</h2></div><Users size={19}/></div>{overview?.recentUsers.length ? overview.recentUsers.map((item) => <div className="admin-row" key={item.id}><span><b>{item.profile?.displayName || item.email}</b><small>{item.email}</small></span><span className={`admin-status ${item.status.toLowerCase()}`}>{item.status}</span></div>) : <p className="admin-empty">{t('noRecentRegistrationsYet')}</p>}</section>
    </>}

    {section === 'discovery' && <PersianPodcastDiscoveryCenter locale={locale} />}

    {section === 'users' && <section className="admin-panel"><h2>{t('userManagement')}</h2><input className="admin-search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} onKeyDown={(event) => { if (event.key === 'Enter' && page > 1) setPage(1); }} placeholder={t('searchByEmailOr')}/><div className="admin-list">{users.map((item) => <div className="admin-row" key={item.id}><span><b>{item.profile?.displayName || item.email}</b><small>{item.email} · {item.status}</small></span><button type="button" disabled={!!busy || item.id === user.id} onClick={() => void action(item.id, () => authenticatedRequest('/admin/users/' + item.id + '/status', { method: 'PATCH', body: JSON.stringify({ status: item.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE', reason: 'Admin console action' }) }))}>{item.status === 'ACTIVE' ? (t('suspend')) : (t('reactivate'))}</button></div>)}</div>{!users.length && <p className="admin-empty">{t('noUsersMatchThis')}</p>}<Pagination page={pageInfo.page} pageSize={pageInfo.pageSize} total={pageInfo.total} onPage={setPage} labelPrev={t('previous')} labelNext={t('next')} /></section>}

    {section === 'podcastAccounts' && <section className="admin-panel"><h2>{fa ? 'حساب‌های کاربری پادکست‌ها' : 'Podcast accounts'}</h2><p className="admin-empty">{fa ? 'هر پادکست واردشده یک حساب کاربری مستقل دارد. از این بخش نام، ایمیل، رمز و وضعیت حساب را مدیریت کنید.' : 'Each imported podcast has an independent account. Manage its name, email, password, and status here.'}</p><input className="admin-search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={fa ? 'جست‌وجوی نام پادکست، نام حساب یا ایمیل' : 'Search podcast, account name, or email'} /><div className="admin-list">{podcastAccounts.map((item) => <div className="admin-row" key={item.id}><span><b>{item.profile?.displayName || item.email}</b><small>{item.email} · {item.status}</small><small>{item.podcastsCreated.map((podcast) => podcast.title).join(' · ')}</small></span><span className="admin-actions"><button type="button" disabled={!!busy} onClick={() => void editPodcastAccount(item)}>{fa ? 'ویرایش' : 'Edit'}</button><button type="button" disabled={!!busy} onClick={() => void action(item.id + ':status', () => authenticatedRequest(`/admin/podcast-accounts/${item.id}`, { method: 'PATCH', body: JSON.stringify({ status: item.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }) }))}>{item.status === 'ACTIVE' ? (fa ? 'غیرفعال' : 'Suspend') : (fa ? 'فعال' : 'Activate')}</button><button type="button" disabled={!!busy} onClick={() => { if (window.confirm(fa ? 'این حساب کاربری حذف شود؟ پادکست حذف نمی‌شود.' : 'Delete this account? The podcast will remain.')) void action(item.id + ':delete', () => authenticatedRequest(`/admin/podcast-accounts/${item.id}`, { method: 'DELETE' })); }}>{fa ? 'حذف' : 'Delete'}</button></span></div>)}</div>{!podcastAccounts.length && <p className="admin-empty">{fa ? 'حساب پادکستی یافت نشد.' : 'No podcast accounts found.'}</p>}<Pagination page={pageInfo.page} pageSize={pageInfo.pageSize} total={pageInfo.total} onPage={setPage} labelPrev={t('previous')} labelNext={t('next')} /></section>}

    {section === 'podcasts' && <section className="admin-panel"><h2>{t('podcastModeration')}</h2><label className="admin-filter-label">{t('status')}<select className="admin-search" value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value); }}><option value="">{t('allStatuses')}</option><option value="DRAFT">DRAFT</option><option value="PUBLISHED">PUBLISHED</option><option value="ARCHIVED">ARCHIVED</option></select></label>{podcasts.map((item) => <div className="admin-row" key={item.id}><span><b>{item.title}</b><small>{item.status} · {item._count.episodes} {t('episodes')}{item.isFeatured ? ' · Featured' : ''}</small></span><span className="admin-actions"><button type="button" disabled={!!busy} onClick={() => void action(item.id + 'pub', () => authenticatedRequest('/admin/podcasts/' + item.id + '/status', { method: 'PATCH', body: JSON.stringify({ status: item.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' }) }))}>{item.status === 'PUBLISHED' ? (t('unpublish')) : (t('publish'))}</button><button type="button" disabled={!!busy} onClick={() => void action(item.id + 'feat', () => authenticatedRequest('/admin/podcasts/' + item.id + '/featured', { method: 'PATCH', body: JSON.stringify({ featured: !item.isFeatured }) }))}>{item.isFeatured ? (t('unfeature')) : (t('feature'))}</button></span></div>)}<Pagination page={pageInfo.page} pageSize={pageInfo.pageSize} total={pageInfo.total} onPage={setPage} labelPrev={t('previous')} labelNext={t('next')} /></section>}

    {section === 'episodes' && <section className="admin-panel"><h2>{t('episodeModeration')}</h2><label className="admin-filter-label">{t('status')}<select className="admin-search" value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value); }}><option value="">{t('allStatuses')}</option><option value="DRAFT">DRAFT</option><option value="PUBLISHED">PUBLISHED</option><option value="PROCESSING">PROCESSING</option><option value="FAILED">FAILED</option></select></label>{episodes.map((item) => <div className="admin-row" key={item.id}><span><b>{item.title}</b><small>{item.podcast.title} · {item.status}</small></span><button type="button" disabled={!!busy} onClick={() => void action(item.id, () => authenticatedRequest('/admin/episodes/' + item.id + '/status', { method: 'PATCH', body: JSON.stringify({ status: item.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' }) }))}>{item.status === 'PUBLISHED' ? (t('unpublish')) : (t('publish'))}</button></div>)}<Pagination page={pageInfo.page} pageSize={pageInfo.pageSize} total={pageInfo.total} onPage={setPage} labelPrev={t('previous')} labelNext={t('next')} /></section>}

    {section === 'reports' && <section className="admin-panel"><label className="admin-filter-label">{t('reportStatus')}<select className="admin-search" value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value); }}><option value="">{t('allStatuses')}</option><option value="PENDING">PENDING</option><option value="REVIEWING">REVIEWING</option><option value="RESOLVED">RESOLVED</option><option value="DISMISSED">DISMISSED</option></select></label><div className="admin-panel-title"><div><span className="admin-kicker">TRUST & SAFETY</span><h2>{t('moderationQueue')}</h2></div><ShieldAlert size={19}/></div>{reports.map((item) => <div className="admin-report" key={item.id}><div><b>{item.targetType} · {item.reason}</b><small>{item.reporter.profile?.displayName || item.reporter.email} · {new Date(item.createdAt).toLocaleString(fa ? 'fa-IR' : 'en-US')}</small>{item.details && <p>{item.details}</p>}{item.conversationContext ? <details className="admin-conversation-context"><summary>{t('reviewReportedConversation')}</summary><small>{item.conversationContext.participants.map(p=>p.displayName).join(' · ')}</small>{item.conversationContext.messages.map(message=><p key={message.id}><b>{item.conversationContext?.participants.find(p=>p.id===message.senderId)?.displayName??(t('user'))}:</b> {message.body}<small> · {new Date(message.createdAt).toLocaleString(fa?'fa-IR':'en-US')}</small></p>)}</details> : null}<small>{t('target')}: {item.targetId}</small></div><div className="admin-actions">{(item.targetType==='POST'||item.targetType==='POST_COMMENT')&&<button type="button" disabled={!!busy} onClick={()=>void action('moderate:'+item.id,()=>authenticatedRequest(`/admin/social/${item.targetType==='POST'?'posts':'comments'}/${item.targetId}`,{method:'PATCH',body:JSON.stringify({action:'HIDE',reason:'Removed after moderation review'})}))}>{t('hideContent')}</button>}<select aria-label="Report status" value={item.status} disabled={!!busy} onChange={(event) => void action(item.id, () => authenticatedRequest('/admin/reports/' + item.id, { method: 'PATCH', body: JSON.stringify({ status: event.target.value, resolutionNote: 'Reviewed in admin console' }) }))}><option value="PENDING">PENDING</option><option value="REVIEWING">REVIEWING</option><option value="RESOLVED">RESOLVED</option><option value="DISMISSED">DISMISSED</option></select></div></div>)}<Pagination page={pageInfo.page} pageSize={pageInfo.pageSize} total={pageInfo.total} onPage={setPage} labelPrev={t('previous')} labelNext={t('next')} /></section>}

    {section === 'social' && <section className="admin-panel">
      <div className="admin-panel-title"><div><span className="admin-kicker">SOCIAL INTERACTIONS</span><h2>{fa ? 'مدیریت قابلیت‌های اجتماعی' : 'Social interaction controls'}</h2></div></div>
      {notice ? <p className="admin-empty">{notice}</p> : null}
      <div className="admin-navigation-group">
        <label><input type="checkbox" checked={socialFeatures.master.enabled} disabled={busy === 'social.master'} onChange={(event) => void saveSocialMaster(event.target.checked)} /><b>{fa ? 'کلید اصلی تعاملات اجتماعی' : 'Master social interactions switch'}</b></label>
        <p className="admin-empty">{socialFeatures.master.updatedAt ? `${fa ? 'آخرین تغییر' : 'Last change'}: ${socialFeatures.master.updatedAt}` : (fa ? 'تنظیمات از پیش‌فرض استفاده می‌کند' : 'Using default setting')}</p>
      </div>
      <div className="admin-navigation-options">
        {socialFeatures.features.map((feature) => <div className="admin-navigation-group" key={feature.key}>
          <label><input type="checkbox" checked={feature.enabled} disabled={busy === feature.settingKey || !socialFeatures.master.enabled} onChange={(event) => void saveSocialFeature(feature, event.target.checked)} /><span><b>{fa ? feature.titleFa : feature.titleEn}</b><small>{feature.settingKey}</small></span></label>
          {feature.dependencies.length ? <p className="admin-empty">{fa ? 'وابستگی‌ها: ' : 'Dependencies: '}{feature.dependencies.join(', ')}</p> : null}
          <p className="admin-empty">{feature.updatedAt ? `${fa ? 'آخرین تغییر' : 'Last change'}: ${feature.updatedAt}` : (fa ? 'پیش‌فرض فعال' : 'Enabled by default')}</p>
          <div className="discovery-admin-fields">
            <label>{fa ? 'عنوان فارسی پیام غیرفعال' : 'Persian unavailable title'}<input type="text" value={feature.unavailable.titleFa} onChange={(event) => setSocialFeatures((current) => ({ ...current, features: current.features.map((item) => item.key === feature.key ? { ...item, unavailable: { ...item.unavailable, titleFa: event.target.value } } : item) }))}/></label>
            <label>{fa ? 'متن فارسی پیام غیرفعال' : 'Persian unavailable text'}<input type="text" value={feature.unavailable.descriptionFa} onChange={(event) => setSocialFeatures((current) => ({ ...current, features: current.features.map((item) => item.key === feature.key ? { ...item, unavailable: { ...item.unavailable, descriptionFa: event.target.value } } : item) }))}/></label>
            <label>{fa ? 'عنوان انگلیسی پیام' : 'English unavailable title'}<input type="text" value={feature.unavailable.titleEn} onChange={(event) => setSocialFeatures((current) => ({ ...current, features: current.features.map((item) => item.key === feature.key ? { ...item, unavailable: { ...item.unavailable, titleEn: event.target.value } } : item) }))}/></label>
            <label>{fa ? 'متن انگلیسی پیام' : 'English unavailable text'}<input type="text" value={feature.unavailable.descriptionEn} onChange={(event) => setSocialFeatures((current) => ({ ...current, features: current.features.map((item) => item.key === feature.key ? { ...item, unavailable: { ...item.unavailable, descriptionEn: event.target.value } } : item) }))}/></label>
          </div>
          <label><input type="checkbox" checked={feature.unavailable.show} onChange={(event) => setSocialFeatures((current) => ({ ...current, features: current.features.map((item) => item.key === feature.key ? { ...item, unavailable: { ...item.unavailable, show: event.target.checked } } : item) }))}/>{fa ? 'نمایش پیام غیرفعال بودن' : 'Show unavailable message'}</label>
          <button type="button" className="listener-action" disabled={busy === feature.settingKey} onClick={() => void saveSocialFeature(feature, feature.enabled, feature.unavailable)}>{fa ? 'ذخیره متن و وضعیت' : 'Save status and message'}</button>
        </div>)}
      </div>
    </section>}
    {section === 'audit' && <section className="admin-panel"><div className="admin-panel-title"><div><span className="admin-kicker">ACCOUNTABILITY</span><h2>{t('administratorActivity')}</h2></div><Activity size={19}/></div>{audit.map((item, index) => <div className="admin-row" key={String(item.id || index)}><span><b>{String(item.action || '')}</b><small>{String(item.targetType || '')} · {String(item.targetId || '')}</small></span><small>{String(item.createdAt || '')}</small></div>)}<Pagination page={pageInfo.page} pageSize={pageInfo.pageSize} total={pageInfo.total} onPage={setPage} labelPrev={t('previous')} labelNext={t('next')} /></section>}

    {section === 'navigation' && <section className="admin-panel">
      <div className="admin-panel-title"><div><span className="admin-kicker">EXPERIENCE DESIGN</span><h2>{t('navigationMenuSettings')}</h2></div></div>
      <p className="admin-empty">{t('chooseWhichDestinationsAppear')}</p>
      {([['guestMobile', t('guestMobileMenu')], ['memberMobile', t('signedInMobileMenu')], ['memberDesktop', t('signedInDesktopSidebar')]] as [keyof NavigationSettings,string][]).map(([group,label]) => <div className="admin-navigation-group" key={group}><h3>{label}</h3><div className="admin-navigation-options">{NAV_ITEMS.filter(([id]) => group !== 'guestMobile' || ['home','explore','library','search'].includes(id)).map(([id,faLabel,enLabel]) => <label key={id}><input type="checkbox" checked={navigationSettings[group].includes(id)} onChange={() => toggleNavigationItem(group,id)} /> <span>{fa ? faLabel : enLabel}</span></label>)}</div></div>)}
      <div className="admin-navigation-group"><h3>{t('visibleInterfaceComponents')}</h3><div className="admin-navigation-options">{COMPONENT_ITEMS.map(([key,faLabel,enLabel]) => <label key={key}><input type="checkbox" checked={componentSettings[key]} onChange={() => setComponentSettings((current) => ({ ...current, [key]: !current[key] }))} /> <span>{fa ? faLabel : enLabel}</span></label>)}</div></div>
      <div className="admin-navigation-group"><h3>{t('discoveryPopularPodcastHero')}</h3><div className="admin-navigation-options"><label><input type="checkbox" checked={discoveryHeroSettings.enabled} onChange={() => setDiscoveryHeroSettings(s => ({ ...s, enabled: !s.enabled }))}/><span>{t('enableHeroCarousel')}</span></label></div><div className="discovery-admin-fields"><label>{t('numberOfSlides112')}<input type="number" min={1} max={12} value={discoveryHeroSettings.slideCount} onChange={e=>setDiscoveryHeroSettings(s=>({...s,slideCount:Math.max(1,Math.min(12,Number(e.target.value)||1))}))}/></label><label>{t('slideDurationMilliseconds')}<input type="number" min={3000} max={20000} step={500} value={discoveryHeroSettings.intervalMs} onChange={e=>setDiscoveryHeroSettings(s=>({...s,intervalMs:Math.max(3000,Math.min(20000,Number(e.target.value)||6000))}))}/></label><label>{t('customFeaturedPodcastSlug')}<input type="text" maxLength={120} value={discoveryHeroSettings.selectedPodcastSlug} onChange={e=>setDiscoveryHeroSettings(s=>({...s,selectedPodcastSlug:e.target.value.trim()}))} placeholder="podcast-slug"/></label></div><p className="admin-empty">{t('whenASlugIs')}</p></div>
      <div className="admin-navigation-group admin-home-hero-settings">
        <div className="admin-home-hero-heading"><div><span className="admin-kicker">HOME / HERO EXPERIENCE</span><h3>{t('homeHeroSettingsTitle')}</h3></div><span className="admin-home-hero-status">{homeHeroSettings.mode === 'billboard' ? t('billboardMode') : t('classicHeroMode')}</span></div>
        <p className="admin-empty">{t('homeHeroSettingsDescription')}</p>
        <div className="admin-navigation-options admin-home-hero-modes">
          <label><input type="radio" name="homeHeroMode" checked={homeHeroSettings.mode === 'billboard'} onChange={() => setHomeHeroSettings(s => ({ ...s, mode: 'billboard' }))}/><span><b>{t('billboardMode')}</b><small>{t('billboardModeDescription')}</small></span></label>
          <label><input type="radio" name="homeHeroMode" checked={homeHeroSettings.mode === 'classic'} onChange={() => setHomeHeroSettings(s => ({ ...s, mode: 'classic' }))}/><span><b>{t('classicHeroMode')}</b><small>{t('classicHeroModeDescription')}</small></span></label>
        </div>
        <div className="admin-navigation-options admin-home-hero-toggle"><label><input type="checkbox" checked={homeHeroSettings.autoRotate} onChange={() => setHomeHeroSettings(s => ({ ...s, autoRotate: !s.autoRotate }))}/><span>{t('homeHeroAutoRotate')}</span></label></div>
        {homeHeroSettings.mode === 'billboard' ? <>
          <div className="discovery-admin-fields"><label>{t('billboardInterval')}<input type="number" min={3000} max={20000} step={500} value={homeHeroSettings.billboardIntervalMs} onChange={e=>setHomeHeroSettings(s=>({...s,billboardIntervalMs:Math.max(3000,Math.min(20000,Number(e.target.value)||6500))}))}/></label></div>
          <div className="admin-home-hero-picker">
            <div className="admin-home-hero-picker-heading"><div><h4>{t('sponsoredPodcasts')}</h4><p>{t('sponsoredPodcastsDescription')}</p></div><span>{homeHeroSettings.featuredPodcastIds.length}/10</span></div>
            <input className="admin-search" type="search" value={homeHeroPodcastSearch} onChange={e=>setHomeHeroPodcastSearch(e.target.value)} placeholder={t('searchPublishedPodcasts')} />
            <div className="admin-home-hero-options">
              {homeHeroPodcastOptions.filter(item => `${item.title} ${item.slug} ${item.author ?? ''}`.toLocaleLowerCase().includes(homeHeroPodcastSearch.trim().toLocaleLowerCase())).map(item => {
                const selected = homeHeroSettings.featuredPodcastIds.includes(item.id);
                return <label key={item.id} className={selected ? 'is-selected' : ''}><input type="checkbox" checked={selected} disabled={!selected && homeHeroSettings.featuredPodcastIds.length >= 10} onChange={() => setHomeHeroSettings(s => ({ ...s, featuredPodcastIds: selected ? s.featuredPodcastIds.filter(id => id !== item.id) : [...s.featuredPodcastIds, item.id].slice(0, 10) }))}/><span><b>{item.title}</b><small>{item.author || item.slug}</small></span>{selected ? <em>{t('selected')}</em> : null}</label>;
              })}
              {!homeHeroPodcastOptions.length ? <p className="admin-empty">{t('noPublishedPodcastsForPromotion')}</p> : null}
              {homeHeroPodcastOptions.length > 0 && !homeHeroPodcastOptions.some(item => `${item.title} ${item.slug} ${item.author ?? ''}`.toLocaleLowerCase().includes(homeHeroPodcastSearch.trim().toLocaleLowerCase())) ? <p className="admin-empty">{t('noMatchingPodcasts')}</p> : null}
            </div>
          </div>
        </> : <div className="discovery-admin-fields"><label>{t('classicHeroSlideCount')}<input type="number" min={1} max={12} value={homeHeroSettings.classicSlideCount} onChange={e=>setHomeHeroSettings(s=>({...s,classicSlideCount:Math.max(1,Math.min(12,Number(e.target.value)||1))}))}/></label><label>{t('classicHeroInterval')}<input type="number" min={3000} max={20000} step={500} value={homeHeroSettings.classicIntervalMs} onChange={e=>setHomeHeroSettings(s=>({...s,classicIntervalMs:Math.max(3000,Math.min(20000,Number(e.target.value)||6500))}))}/></label><label>{t('classicHeroSelectedSlug')}<input type="text" maxLength={120} value={homeHeroSettings.classicSelectedPodcastSlug} onChange={e=>setHomeHeroSettings(s=>({...s,classicSelectedPodcastSlug:e.target.value.trim()}))} placeholder="podcast-slug"/></label></div>}
      </div>
      <button type="button" className="listener-action" disabled={navigationSaving} onClick={() => void saveNavigationSettings()}>{navigationSaving ? (t('saving')) : (t('saveInterfaceSettings'))}</button>
    </section>}

    {section === 'appearance' && <section className="admin-panel admin-appearance-settings">
      <div className="admin-panel-title"><div><span className="admin-kicker">DESIGN SYSTEM / SECTION HEADINGS</span><h2>{fa ? 'استایل تیتر بخش‌ها' : 'Section heading styles'}</h2></div><span className="admin-home-hero-status">{fa ? 'تنظیمات ظاهری' : 'Appearance'}</span></div>
      <p className="admin-empty">{fa ? 'یکی از پنج الگوی فشرده را انتخاب کنید. این انتخاب در تمام بخش‌هایی که از section-heading compact استفاده می‌کنند، در فارسی و انگلیسی اعمال می‌شود.' : 'Choose one of five compact heading patterns. The selected style applies across sections using section-heading compact in both Persian and English.'}</p>
      <div className="admin-heading-style-grid">
        {([['minimal', fa ? 'مینیمال' : 'Minimal', fa ? 'ساده و خلوت با تمرکز روی عنوان' : 'Quiet, clean and title-focused'], ['underline', fa ? 'خط تأکیدی' : 'Accent underline', fa ? 'خط رنگی ظریف زیر عنوان' : 'A refined accent line under the title'], ['glass', fa ? 'شیشه‌ای' : 'Glass surface', fa ? 'پس‌زمینه شیشه‌ای با مرز لطیف' : 'Soft glass surface with a subtle border'], ['editorial', fa ? 'ادیتوریال' : 'Editorial', fa ? 'چیدمان مجله‌ای با خط عمودی' : 'Editorial layout with a vertical rule'], ['marker', fa ? 'نشان‌دار' : 'Marker', fa ? 'نشان رنگی کوچک کنار عنوان' : 'A compact color marker beside the title']] as [SectionHeadingStyle,string,string][]).map(([style,label,description]) => <label key={style} className={`admin-heading-style-option${sectionHeadingStyle === style ? ' is-selected' : ''}`}>
          <input type="radio" name="sectionHeadingStyle" value={style} checked={sectionHeadingStyle === style} onChange={() => setSectionHeadingStyle(style)} />
          <span className={`section-heading compact admin-heading-style-preview preview-${style}`}><span><span className="eyebrow muted">{fa ? 'پیشنهادهای منتخب' : 'CURATED FOR YOU'}</span><b>{fa ? 'عنوان بخش نمونه' : 'Sample section title'}</b><small>{fa ? 'توضیح کوتاه برای پیش‌نمایش' : 'A short supporting description'}</small></span><i>{fa ? 'مشاهده همه ↗' : 'View all ↗'}</i></span>
          <span className="admin-heading-style-copy"><b>{label}</b><small>{description}</small></span>
          {sectionHeadingStyle === style ? <em>{fa ? 'انتخاب شده' : 'Selected'}</em> : null}
        </label>)}
      </div>
      <TypographySettingsPanel fa={fa} settings={typographySettings} onChange={setTypographySettings} onCancel={() => setTypographySettings(savedTypographySettings)}/>
      <div className="admin-page-sections-settings">
        <div className="admin-panel-title"><div><span className="admin-kicker">PAGE BUILDER / REUSABLE RAILS</span><h3>{fa ? 'مدیریت ریل‌های قابل‌جایگذاری' : 'Configurable page rails'}</h3></div></div>
        <p className="admin-empty">{fa ? 'رتبه‌بندی پادکست‌ها و تازه‌منتشرشده‌ها را مستقل فعال کنید، صفحات مقصد را انتخاب کنید و محل قرارگیری هر ریل را مشخص کنید. این تنظیمات روی صفحات فارسی و انگلیسی اعمال می‌شود.' : 'Enable each rail independently, choose destination pages and placement. These settings apply to both locales.'}</p>
        {(['ranking','latest'] as const).map((key) => {
          const item = pageSectionSettings[key];
          const isRanking = key === 'ranking';
          return <div className="admin-navigation-group admin-page-section-card" key={key}>
            <div className="admin-page-section-card__heading"><div><h4>{isRanking ? (fa ? 'ریل ۱۰ پادکست پرشنونده' : 'Top 10 ranking rail') : (fa ? 'اسلایدر تازه منتشرشده‌ها' : 'Recently released slider')} </h4><p>{isRanking ? (fa ? 'رتبه‌بندی واقعی بر اساس زمان شنیدن' : 'Real listening-time ranking') : (fa ? 'جدیدترین قسمت‌های منتشرشده' : 'Latest published episodes')}</p></div><label className="admin-page-section-enable"><input type="checkbox" checked={item.enabled} onChange={(event) => setPageSectionSettings((current) => ({ ...current, [key]: { ...current[key], enabled: event.target.checked } }))}/><span>{fa ? 'فعال' : 'Enabled'}</span></label></div>
            <div className="admin-page-section-pages"><b>{fa ? 'نمایش در صفحات' : 'Show on pages'}</b><div className="admin-navigation-options">{PAGE_SECTION_PAGES.map(([pageKey, faLabel, enLabel]) => <label key={pageKey}><input type="checkbox" checked={item.pages.includes(pageKey)} onChange={() => togglePageForSection(key, pageKey)}/><span>{fa ? faLabel : enLabel}</span></label>)}</div></div>
            <div className="discovery-admin-fields"><label>{fa ? 'محل قرارگیری' : 'Placement'}<select value={item.position} onChange={(event) => setPageSectionSettings((current) => ({ ...current, [key]: { ...current[key], position: event.target.value as PageSectionRule['position'] } }))}><option value="top">{fa ? 'ابتدای محتوای صفحه' : 'Top of page content'}</option><option value="after-hero" disabled={item.pages.some((page) => page !== 'home')}>{fa ? 'بلافاصله بعد از Hero (فقط خانه)' : 'After hero (home only)'}</option><option value="bottom">{fa ? 'انتهای محتوای صفحه' : 'Bottom of page content'}</option></select></label></div>
          </div>;
        })}
        <div className="admin-navigation-group"><h4>{fa ? 'تنظیمات اسلایدر تازه منتشرشده‌ها' : 'Recently released slider behavior'}</h4><div className="discovery-admin-fields"><label>{fa ? 'تعداد قسمت‌ها (۴ تا ۲۰)' : 'Episode count (4–20)'}<input type="number" min={4} max={20} value={pageSectionSettings.latestLimit} onChange={(event) => setPageSectionSettings((current) => ({ ...current, latestLimit: Math.max(4, Math.min(20, Number(event.target.value) || 10)) }))}/></label><label>{fa ? 'فاصله چرخش (میلی‌ثانیه)' : 'Rotation interval (ms)'}<input type="number" min={3000} max={20000} step={500} value={pageSectionSettings.latestIntervalMs} onChange={(event) => setPageSectionSettings((current) => ({ ...current, latestIntervalMs: Math.max(3000, Math.min(20000, Number(event.target.value) || 6000)) }))}/></label></div><div className="admin-navigation-options"><label><input type="checkbox" checked={pageSectionSettings.autoRotate} onChange={(event) => setPageSectionSettings((current) => ({ ...current, autoRotate: event.target.checked }))}/><span>{fa ? 'چرخش خودکار اسلایدر تازه‌منتشرشده‌ها' : 'Auto-rotate recent releases slider'}</span></label></div></div>
        <div className="admin-navigation-group admin-community-widget-settings"><div><h4>{fa ? 'مدیریت ویجت‌های جامعه و کاربران' : 'Community and listener widgets'}</h4><p>{fa ? 'هر فهرست را فعال کنید، تعداد کارت‌ها، نوع نمایش و صفحه/محل قرارگیری را جداگانه انتخاب کنید.' : 'Enable each list and configure card count, card density, destination pages and placement independently.'}</p></div>
          {([['onlineUsers', fa ? 'کاربران آنلاین' : 'Online users', fa ? 'کاربران فعال در پنج دقیقهٔ اخیر؛ نمایش به‌صورت پیش‌فرض خاموش است.' : 'Members active in the last five minutes; off by default.'], ['activeUsers', fa ? 'کاربران فعال' : 'Active users', fa ? 'کاربرانی که در ۳۰ روز اخیر فعالیت داشته‌اند' : 'Members active in the last 30 days'], ['recentDiscussions', fa ? 'بحث‌های جدید' : 'Recent discussions', fa ? 'آخرین موضوعات گفت‌وگو در اپیزودهای عمومی' : 'Latest topics from public episode discussions']] as [keyof PageSectionSettings['communityWidgets'], string, string][]).map(([key, title, description]) => {
            const item = pageSectionSettings.communityWidgets[key];
            return <div className="admin-page-section-card" key={key}><div className="admin-page-section-card__heading"><div><h4>{title}</h4><p>{description}</p></div><label className="admin-page-section-enable"><input type="checkbox" checked={item.enabled} onChange={(event) => setPageSectionSettings((current) => ({ ...current, communityWidgets: { ...current.communityWidgets, [key]: { ...current.communityWidgets[key], enabled: event.target.checked } } }))}/><span>{fa ? 'فعال' : 'Enabled'}</span></label></div>
              <div className="admin-page-section-pages"><b>{fa ? 'صفحات نمایش' : 'Display pages'}</b><div className="admin-navigation-options">{(['home','explore','community'] as const).map((pageKey) => <label key={pageKey}><input type="checkbox" checked={item.pages.includes(pageKey)} onChange={() => toggleCommunityWidgetPage(key, pageKey)}/><span>{pageKey === 'home' ? (fa ? 'خانه' : 'Home') : pageKey === 'explore' ? (fa ? 'کاوش' : 'Explore') : (fa ? 'جامعه' : 'Community')}</span></label>)}</div></div>
              <div className="discovery-admin-fields"><label>{fa ? 'تعداد کارت‌ها (۳ تا ۲۰)' : 'Card count (3–20)'}<input type="number" min={3} max={20} value={item.limit} onChange={(event) => setPageSectionSettings((current) => ({ ...current, communityWidgets: { ...current.communityWidgets, [key]: { ...current.communityWidgets[key], limit: Math.max(3, Math.min(20, Number(event.target.value) || 3)) } } }))}/></label><label>{fa ? 'محل قرارگیری' : 'Placement'}<select value={item.position} onChange={(event) => setPageSectionSettings((current) => ({ ...current, communityWidgets: { ...current.communityWidgets, [key]: { ...current.communityWidgets[key], position: event.target.value as CommunityWidgetRule['position'] } } }))}><option value="top">{fa ? 'ابتدای صفحه' : 'Top'}</option><option value="bottom">{fa ? 'انتهای صفحه' : 'Bottom'}</option><option value="after-hero" disabled={item.pages.some((page) => page !== 'home')}>{fa ? 'بعد از Hero (فقط خانه)' : 'After hero (Home only)'}</option></select></label><label>{fa ? 'تراکم کارت‌ها' : 'Card density'}<select value={item.cardStyle} onChange={(event) => setPageSectionSettings((current) => ({ ...current, communityWidgets: { ...current.communityWidgets, [key]: { ...current.communityWidgets[key], cardStyle: event.target.value as CommunityWidgetRule['cardStyle'] } } }))}><option value="compact">{fa ? 'فشرده' : 'Compact'}</option><option value="comfortable">{fa ? 'معمولی' : 'Comfortable'}</option><option value="detailed">{fa ? 'جزئیات بیشتر' : 'Detailed'}</option></select></label></div>
            </div>;
          })}
        </div>
      </div>
      <button type="button" className="listener-action" disabled={navigationSaving} onClick={() => void saveAppearanceSettings()}>{navigationSaving ? t('saving') : (fa ? 'ذخیره استایل و تنظیمات ریل‌ها' : 'Save appearance and rail settings')}</button>
      {identity?.roles.some((role) => role === 'SUPER_ADMIN' || role === 'PLATFORM_ADMIN') ? <div className="admin-appearance-access"><div className="admin-panel-title"><div><span className="admin-kicker">DELEGATED ACCESS</span><h3>{fa ? 'اعطای دسترسی به کاربران' : 'Grant access to users'}</h3></div></div><p className="admin-empty">{fa ? 'کاربران انتخاب‌شده فقط به استایل تیترها و تنظیمات ریل‌های صفحه دسترسی خواهند داشت؛ نه سایر بخش‌های مدیریت.' : 'Selected users can manage section-heading styles and page rails only, not other administration areas.'}</p><input className="admin-search" type="search" value={appearanceUserSearch} onChange={(event) => setAppearanceUserSearch(event.target.value)} placeholder={fa ? 'جست‌وجوی نام یا ایمیل' : 'Search name or email'} /><div className="admin-appearance-user-list">{appearanceAccess.users.filter((item) => `${item.email} ${item.profile?.displayName ?? ''}`.toLocaleLowerCase().includes(appearanceUserSearch.trim().toLocaleLowerCase())).map((item) => <label key={item.id}><span><b>{item.profile?.displayName || item.email}</b><small>{item.email}</small></span><input type="checkbox" checked={appearanceAccess.userIds.includes(item.id)} disabled={navigationSaving} onChange={(event) => void saveAppearanceAccess(event.target.checked ? [...appearanceAccess.userIds, item.id] : appearanceAccess.userIds.filter((id) => id !== item.id))} /></label>)}{!appearanceAccess.users.length ? <p className="admin-empty">{fa ? 'کاربر فعالی برای اعطای دسترسی یافت نشد.' : 'No eligible active users found.'}</p> : null}</div></div> : null}
    </section>}

    {section === 'account' && <section className="admin-panel"><div className="admin-account-heading"><span className="admin-kicker">SECURE ADMIN ACCOUNT</span><h2>{t('administratorProfile')}</h2><p>{t('manageYourDisplayIdentity')}</p></div><div className="admin-account-summary"><strong>{identity?.profile?.displayName || identity?.email}</strong><span>{identity?.email}</span><small>{identity?.roles.join(' · ')}</small></div><ProfileEditor locale={locale}/></section>}
  </main>;
}
