'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Headphones, Sparkles, TrendingUp } from 'lucide-react';
import { PodcastArtwork } from '@/components/podcast-artwork';

type Podcast = { id: string; title: string; slug: string; author?: string | null; coverImageUrl?: string | null };
type Episode = { id: string; title: string; slug?: string | null; imageUrl?: string | null; publishedAt?: string | null; podcast: { title: string; slug: string; coverImageUrl?: string | null; author?: string | null } };
type SectionRule = { enabled: boolean; pages: string[]; position: 'top' | 'after-hero' | 'bottom' };
type WidgetRule = { enabled: boolean; pages: string[]; position: 'top' | 'after-hero' | 'bottom'; limit: number; cardStyle: 'compact' | 'comfortable' | 'detailed' };
type CommunityWidgets = { onlineUsers: WidgetRule; activeUsers: WidgetRule; recentDiscussions: WidgetRule };
type Person = { id: string; lastSeenAt: string; profile: { displayName: string; handle: string | null; avatarKey: string | null } | null };
type Discussion = { id: string; title: string; body: string; createdAt: string; startSeconds: number; author: { id: string; profile: { displayName: string; handle: string | null; avatarKey: string | null } | null }; episode: { id: string; title: string; podcast: { title: string; slug: string } } };
type Payload = {
  settings: { ranking: SectionRule; latest: SectionRule; latestLimit: number; latestIntervalMs: number; autoRotate: boolean; communityWidgets?: CommunityWidgets };
  popularPodcasts: Podcast[];
  latestEpisodes: Episode[];
  communityWidgets?: { onlineUsers: Person[]; activeUsers: Person[]; recentDiscussions: Discussion[] };
};
const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

export function PageSectionSlot({ locale, pageKey, slot }: { locale: 'fa' | 'en'; pageKey: string; slot: 'top' | 'after-hero' | 'bottom' }) {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [activeLatest, setActiveLatest] = useState(0);
  const rankingRef = useRef<HTMLDivElement>(null);
  const latestRef = useRef<HTMLDivElement>(null);
  const widgetRules = payload?.settings.communityWidgets;
  const widgetData = payload?.communityWidgets;
  const fa = locale === 'fa';

  useEffect(() => {
    let active = true;
    fetch(`${API}/catalog/page-sections`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((body: { data?: Payload } | null) => { if (active && body?.data) setPayload(body.data); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const rankingVisible = !!payload?.settings.ranking.enabled && payload.settings.ranking.pages.includes(pageKey) && payload.settings.ranking.position === slot;
  const latestVisible = !!payload?.settings.latest.enabled && payload.settings.latest.pages.includes(pageKey) && payload.settings.latest.position === slot;
  const latest = useMemo(() => payload?.latestEpisodes ?? [], [payload]);

  useEffect(() => {
    if (!latestVisible || !payload?.settings.autoRotate || latest.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActiveLatest((index) => (index + 1) % latest.length), Math.max(3000, Math.min(20000, payload.settings.latestIntervalMs)));
    return () => window.clearInterval(timer);
  }, [latestVisible, payload?.settings.autoRotate, payload?.settings.latestIntervalMs, latest.length]);

  useEffect(() => {
    if (!latestVisible || !latestRef.current || latest.length < 2) return;
    const activeCard = latestRef.current.children.item(activeLatest) as HTMLElement | null;
    activeCard?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
  }, [activeLatest, latestVisible, latest.length]);

  const widgetVisible = (key: keyof CommunityWidgets) => {
    const rule = widgetRules?.[key];
    return !!rule?.enabled && rule.pages.includes(pageKey) && rule.position === slot;
  };
  const onlineVisible = widgetVisible('onlineUsers');
  const activeVisible = widgetVisible('activeUsers');
  const discussionsVisible = widgetVisible('recentDiscussions');
  if (!payload || (!rankingVisible && !latestVisible && !onlineVisible && !activeVisible && !discussionsVisible)) return null;
  const scroll = (ref: { current: HTMLDivElement | null }, direction: -1 | 1) => {
    const element = ref.current;
    if (!element) return;
    element.scrollBy({ left: direction * Math.max(220, element.clientWidth * .72) * (fa ? -1 : 1), behavior: 'smooth' });
  };

  return <div className="configurable-page-sections" dir={fa ? 'rtl' : 'ltr'}>
    {rankingVisible ? <section className="configurable-rail configurable-rail--ranking" aria-label={fa ? 'پادکست‌های پرشنونده' : 'Most listened podcasts'}>
      <header className="configurable-rail__heading"><div><span><TrendingUp size={13}/>{fa ? 'رتبه‌بندی واقعی' : 'LISTENING CHART'}</span><h2>{fa ? '۱۰ پادکست پرشنونده' : 'Top 10 most listened podcasts'}</h2><p>{fa ? 'بر اساس مجموع زمان شنیدن در ۳۰ روز اخیر' : 'Based on total listening time over the last 30 days'}</p></div><b>TOP 10</b></header>
      {payload.popularPodcasts.length ? <div className="configurable-rail__shell"><button type="button" onClick={() => scroll(rankingRef, -1)} aria-label={fa ? 'قبلی' : 'Previous'}><ChevronLeft size={18}/></button><div className="configurable-rail__track" ref={rankingRef}>{payload.popularPodcasts.slice(0, 10).map((podcast, index) => <Link className="configurable-ranking-card" href={`/${locale}/podcasts/${podcast.slug}`} key={podcast.id}><b className="configurable-ranking-card__number">{String(index + 1).padStart(2, '0')}</b><span className="configurable-ranking-card__cover"><PodcastArtwork src={podcast.coverImageUrl} source="podcast" loading="lazy" fallback={<Headphones size={22}/>} /></span><span className="configurable-ranking-card__meta"><strong>{podcast.title}</strong><small>{podcast.author || (fa ? 'پادکست' : 'Podcast')}</small></span></Link>)}</div><button type="button" onClick={() => scroll(rankingRef, 1)} aria-label={fa ? 'بعدی' : 'Next'}><ChevronRight size={18}/></button></div> : <p className="configurable-rail__empty">{fa ? 'هنوز داده کافی برای رتبه‌بندی وجود ندارد.' : 'There is not enough listening data to rank podcasts yet.'}</p>}
    </section> : null}

    {latestVisible ? <section className="configurable-rail configurable-rail--latest" aria-label={fa ? 'تازه منتشر شده‌ها' : 'Recently released episodes'}>
      <header className="configurable-rail__heading"><div><span><Sparkles size={13}/>{fa ? 'تازه از راه رسیده' : 'FRESHLY RELEASED'}</span><h2>{fa ? 'تازه منتشر شده‌ها' : 'Recently released'}</h2><p>{fa ? 'جدیدترین قسمت‌های منتشرشده' : 'The latest published episodes'}</p></div><div className="configurable-rail__latest-controls"><button type="button" onClick={() => { setActiveLatest((index) => (index - 1 + latest.length) % Math.max(1, latest.length)); scroll(latestRef, -1); }} aria-label={fa ? 'قسمت قبلی' : 'Previous episode'}><ChevronLeft size={17}/></button><button type="button" onClick={() => { setActiveLatest((index) => (index + 1) % Math.max(1, latest.length)); scroll(latestRef, 1); }} aria-label={fa ? 'قسمت بعدی' : 'Next episode'}><ChevronRight size={17}/></button></div></header>
      {latest.length ? <div className="configurable-rail__track configurable-rail__track--episodes" ref={latestRef}>{latest.map((episode, index) => <Link className={`configurable-episode-card${index === activeLatest ? ' is-active' : ''}`} href={`/${locale}/episodes/${episode.id}`} key={episode.id} onMouseEnter={() => setActiveLatest(index)}><span className="configurable-episode-card__cover"><PodcastArtwork src={episode.imageUrl || episode.podcast.coverImageUrl} source="episode" loading="lazy" fallback={<Headphones size={23}/>} /></span><span className="configurable-episode-card__meta"><strong>{episode.title}</strong><small>{episode.podcast.title}</small></span></Link>)}</div> : <p className="configurable-rail__empty">{fa ? 'هنوز قسمت تازه‌ای منتشر نشده است.' : 'No recently published episodes yet.'}</p>}
    </section> : null}

    {(onlineVisible || activeVisible) ? <section className="community-widget-rail" aria-label={fa ? 'کاربران جامعه' : 'Community members'}>
      {onlineVisible ? <div className={`community-widget-block community-widget-block--${widgetRules?.onlineUsers.cardStyle ?? 'compact'}`}><header><div><span>{fa ? 'همین حالا' : 'RIGHT NOW'}</span><h2>{fa ? 'کاربران آنلاین' : 'Online listeners'}</h2></div><b className="community-widget-live-dot">{fa ? 'آنلاین' : 'LIVE'}</b></header><div className="community-widget-people">{(widgetData?.onlineUsers ?? []).slice(0, widgetRules?.onlineUsers.limit ?? 8).map((person) => <Link className="community-widget-person" href={`/${locale}/profiles/${person.profile?.handle}`} key={person.id}>{person.profile?.avatarKey ? <img src={`${API}/profiles/${person.profile.handle}/avatar`} alt="" loading="lazy"/> : <span className="community-widget-avatar">{person.profile?.displayName?.slice(0,1) ?? '•'}</span>}<span><strong>{person.profile?.displayName}</strong><small>{fa ? 'در حال فعالیت' : 'Online now'}</small></span><i/></Link>)}{!widgetData?.onlineUsers?.length ? <p className="configurable-rail__empty">{fa ? 'در حال حاضر کاربر آنلاینی در دسترس نیست.' : 'No listeners are online right now.'}</p> : null}</div></div> : null}
      {activeVisible ? <div className={`community-widget-block community-widget-block--${widgetRules?.activeUsers.cardStyle ?? 'compact'}`}><header><div><span>{fa ? '۳۰ روز اخیر' : 'LAST 30 DAYS'}</span><h2>{fa ? 'کاربران فعال' : 'Recently active listeners'}</h2></div></header><div className="community-widget-people">{(widgetData?.activeUsers ?? []).slice(0, widgetRules?.activeUsers.limit ?? 8).map((person) => <Link className="community-widget-person" href={`/${locale}/profiles/${person.profile?.handle}`} key={person.id}>{person.profile?.avatarKey ? <img src={`${API}/profiles/${person.profile.handle}/avatar`} alt="" loading="lazy"/> : <span className="community-widget-avatar">{person.profile?.displayName?.slice(0,1) ?? '•'}</span>}<span><strong>{person.profile?.displayName}</strong><small>{fa ? 'عضو فعال' : 'Active member'}</small></span></Link>)}{!widgetData?.activeUsers?.length ? <p className="configurable-rail__empty">{fa ? 'هنوز فعالیت عمومی ثبت نشده است.' : 'No public activity is available yet.'}</p> : null}</div></div> : null}
    </section> : null}
    {discussionsVisible ? <section className={`community-widget-block community-widget-block--discussions community-widget-block--${widgetRules?.recentDiscussions.cardStyle ?? 'comfortable'}`}><header><div><span>{fa ? 'گفت‌وگوهای تازه' : 'COMMUNITY TALK'}</span><h2>{fa ? 'بحث‌های جدید' : 'Recent discussions'}</h2></div><Link href={`/${locale}/community`}>{fa ? 'همه بحث‌ها' : 'Community'} ↗</Link></header><div className="community-widget-discussions">{(widgetData?.recentDiscussions ?? []).slice(0, widgetRules?.recentDiscussions.limit ?? 6).map((discussion) => <Link href={`/${locale}/episodes/${discussion.episode.id}?t=${discussion.startSeconds}`} key={discussion.id}><span className="community-widget-discussion-avatar">{discussion.author.profile?.displayName?.slice(0,1) ?? '•'}</span><span><strong>{discussion.title}</strong><small>{discussion.author.profile?.displayName ?? (fa ? 'کاربر' : 'Listener')} · {discussion.episode.podcast.title}</small><em>{discussion.body}</em></span><b>↗</b></Link>)}{!widgetData?.recentDiscussions?.length ? <p className="configurable-rail__empty">{fa ? 'هنوز بحث تازه‌ای ثبت نشده است.' : 'No recent discussions yet.'}</p> : null}</div></section> : null}
  </div>;
}
