'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpLeft, ArrowUpRight, ChevronLeft, ChevronRight, Headphones, Sparkles, TrendingUp } from 'lucide-react';
import type { CatalogPodcast } from '@/lib/catalog';
import { PodcastArtwork } from '@/components/podcast-artwork';

type Props = {
  popularPodcasts: CatalogPodcast[];
  sponsoredPodcasts: CatalogPodcast[];
  locale: 'fa' | 'en';
  intervalMs: number;
  autoRotate: boolean;
  title: string;
  description: string;
  exploreLabel: string;
  detailLabel: string;
  sponsoredLabel: string;
  popularLabel: string;
  emptyLabel: string;
};

/**
 * بیلبورد صفحه خانه: جایگاه مستقل تبلیغات/پیشنهاد ویژه در کنار رتبه‌بندی
 * ارگانیک ۱۰ پادکست پرشنونده. محتوای تبلیغاتی هرگز رتبه‌های واقعی را جابه‌جا نمی‌کند.
 */
export function HomePodcastBillboard({
  popularPodcasts,
  sponsoredPodcasts,
  locale,
  intervalMs,
  autoRotate,
  title,
  description,
  exploreLabel,
  detailLabel,
  sponsoredLabel,
  emptyLabel
}: Props) {
  const isFa = locale === 'fa';
  const popular = useMemo(() => popularPodcasts.filter((item) => item.totalEpisodes > 0).slice(0, 10), [popularPodcasts]);
  const sponsored = useMemo(() => sponsoredPodcasts.filter((item) => item.totalEpisodes > 0).slice(0, 10), [sponsoredPodcasts]);
  const spotlightItems = useMemo(() => {
    const sponsoredIds = new Set(sponsored.map((item) => item.id));
    return [...sponsored, ...popular.filter((item) => !sponsoredIds.has(item.id))];
  }, [sponsored, popular]);
  const [activeId, setActiveId] = useState(() => sponsored[0]?.id ?? popular[0]?.id ?? '');
  const [paused, setPaused] = useState(false);
  const [hoveredSide, setHoveredSide] = useState<'previous' | 'next' | null>(null);
  const touchStartX = useRef<number | null>(null);
  const active = spotlightItems.find((item) => item.id === activeId) ?? spotlightItems[0] ?? null;
  const activeIsSponsored = !!active && sponsored.some((item) => item.id === active.id);
  const activeIndex = Math.max(0, spotlightItems.findIndex((item) => item.id === active?.id));

  useEffect(() => {
    if (!autoRotate || paused || spotlightItems.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveId((current) => {
        const index = spotlightItems.findIndex((item) => item.id === current);
        return spotlightItems[(index + 1 + spotlightItems.length) % spotlightItems.length]?.id ?? current;
      });
    }, Math.max(3000, Math.min(20000, intervalMs)));
    return () => window.clearInterval(timer);
  }, [autoRotate, paused, spotlightItems, intervalMs]);

  const move = (direction: -1 | 1) => {
    if (!spotlightItems.length) return;
    const nextIndex = (activeIndex + direction + spotlightItems.length) % spotlightItems.length;
    setActiveId(spotlightItems[nextIndex]?.id ?? '');
  };


  return (
    <section
      className="home-podcast-billboard"
      aria-label={title}
      dir={isFa ? 'rtl' : 'ltr'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false); }}
    >
      <div className="home-podcast-billboard__ambient home-podcast-billboard__ambient--one" />
      <div className="home-podcast-billboard__ambient home-podcast-billboard__ambient--two" />
      <header className="home-podcast-billboard__header">
        <div>
          <span className="home-podcast-billboard__eyebrow"><Sparkles size={14} /> CASTAMINOFEN / LISTENING CHART</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <Link className="home-podcast-billboard__explore" href={`/${locale}/explore`}>
          {exploreLabel}{isFa ? <ArrowUpLeft size={17} /> : <ArrowUpRight size={17} />}
        </Link>
      </header>

      <div className="home-podcast-billboard__body">
        <div
          className="home-podcast-billboard__spotlight"
          aria-live="polite"
          onMouseMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            setHoveredSide(event.clientX < bounds.left + bounds.width / 2 ? 'previous' : 'next');
          }}
          onMouseLeave={() => setHoveredSide(null)}
          onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; setHoveredSide(null); }}
          onTouchEnd={(event) => {
            const start = touchStartX.current;
            const end = event.changedTouches[0]?.clientX;
            touchStartX.current = null;
            if (start === null || start === undefined || end === undefined || Math.abs(end - start) < 48) return;
            const physicalDirection = end < start ? 1 : -1;
            const direction = (isFa ? -physicalDirection : physicalDirection) as -1 | 1;
            move(direction);
          }}
        >
          {active ? (
            <>
              <div className="home-podcast-billboard__spotlight-art" key={active.id}>
                <div className="home-podcast-billboard__art-glow" />
                <Link href={`/${locale}/podcasts/${active.slug}`} className="home-podcast-billboard__cover" aria-label={active.title}>
                  <PodcastArtwork src={active.coverImageUrl} source="podcast" decoding="async" fallback={<span><Headphones size={56} /><b>C.</b></span>} />
                </Link>
                <div className="home-podcast-billboard__floating-note"><Headphones size={14} /> {active.totalEpisodes.toLocaleString(locale)} {isFa ? 'قسمت منتشرشده' : 'published episodes'}</div>
              </div>
              <div className="home-podcast-billboard__spotlight-copy" key={`${active.id}-copy`}>
                <div className="home-podcast-billboard__labels">
                  {activeIsSponsored ? <span className="home-podcast-billboard__sponsored"><Sparkles size={12} /> {sponsoredLabel}</span> : <span className="home-podcast-billboard__rank"><TrendingUp size={12} /> {isFa ? `رتبه ${popular.findIndex((item) => item.id === active.id) + 1} در محبوب‌ترین‌ها` : `RANKED #${popular.findIndex((item) => item.id === active.id) + 1}`}</span>}
                  <span className="home-podcast-billboard__format">{isFa ? 'پادکست منتخب' : 'PODCAST SPOTLIGHT'}</span>
                </div>
                <h2>{active.title}</h2>
                <p>{active.description?.trim().slice(0, 190) || active.author || (isFa ? 'برای شنیدن، کشف و تجربه‌ای تازه آماده شوید.' : 'A fresh listening experience, ready to discover.')}</p>
                <Link href={`/${locale}/podcasts/${active.slug}`} className="home-podcast-billboard__listen">{detailLabel}{isFa ? <ArrowUpLeft size={16} /> : <ArrowUpRight size={16} />}</Link>
              </div>
            </>
          ) : (
            <div className="home-podcast-billboard__empty"><span><Headphones size={32} /></span><h2>{isFa ? 'به‌زودی در اینجا می‌شنوید' : 'Your next listening discovery'}</h2><p>{emptyLabel}</p><Link href={`/${locale}/explore`}>{exploreLabel}</Link></div>
          )}
          {spotlightItems.length > 1 ? (
            <div className="home-podcast-billboard__controls" aria-label={isFa ? 'پیمایش پادکست‌های ویژه' : 'Featured podcast navigation'}>
              <button
                type="button"
                className={`home-podcast-billboard__nav-button home-podcast-billboard__nav-button--previous${hoveredSide === 'previous' ? ' is-visible' : ''}`}
                onClick={() => move(-1)}
                aria-label={isFa ? 'پادکست قبلی' : 'Previous podcast'}
                onFocus={() => setHoveredSide('previous')}
                onBlur={() => setHoveredSide(null)}
              ><ChevronLeft size={21} /></button>
              <button
                type="button"
                className={`home-podcast-billboard__nav-button home-podcast-billboard__nav-button--next${hoveredSide === 'next' ? ' is-visible' : ''}`}
                onClick={() => move(1)}
                aria-label={isFa ? 'پادکست بعدی' : 'Next podcast'}
                onFocus={() => setHoveredSide('next')}
                onBlur={() => setHoveredSide(null)}
              ><ChevronRight size={21} /></button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** ریل مستقل رتبه‌بندی ارگانیک؛ خارج از قاب و ساختار بیلبورد نمایش داده می‌شود. */
export function HomePodcastRankingRail({
  popularPodcasts,
  locale,
  popularLabel,
  emptyLabel
}: Pick<Props, 'popularPodcasts' | 'locale' | 'popularLabel' | 'emptyLabel'>) {
  const railRef = useRef<HTMLDivElement>(null);
  const isFa = locale === 'fa';
  const popular = useMemo(() => popularPodcasts.filter((item) => item.totalEpisodes > 0).slice(0, 10), [popularPodcasts]);

  const scrollRail = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const distance = Math.max(220, Math.round(rail.clientWidth * 0.72));
    rail.scrollBy({ left: direction * distance * (isFa ? -1 : 1), behavior: 'smooth' });
  };

  return (
    <section className="home-podcast-ranking" dir={isFa ? 'rtl' : 'ltr'} aria-label={popularLabel}>
      <div className="home-podcast-ranking__heading">
        <div>
          <span className="home-podcast-ranking__eyebrow">{isFa ? 'بر پایه زمان شنیدن واقعی' : 'BASED ON REAL LISTENING TIME'}</span>
          <h2>{popularLabel}</h2>
          <p>{isFa ? '۱۰ پادکست برتر بر اساس مجموع زمان شنیدن در ۳۰ روز اخیر' : 'Top 10 podcasts by total listening time over the last 30 days'}</p>
        </div>
        <span className="home-podcast-ranking__count">TOP 10</span>
      </div>
      {popular.length ? (
        <div className="home-podcast-ranking__rail-shell">
          <button type="button" className="home-podcast-ranking__arrow home-podcast-ranking__arrow--previous" onClick={() => scrollRail(-1)} aria-label={isFa ? 'موارد قبلی' : 'Scroll to previous podcasts'}><ChevronLeft size={19} /></button>
          <div className="home-podcast-ranking__rail" ref={railRef}>
            {popular.map((podcast, index) => (
              <Link className="home-podcast-ranking__card" href={`/${locale}/podcasts/${podcast.slug}`} key={podcast.id}>
                <span className="home-podcast-ranking__position">{String(index + 1).padStart(2, '0')}</span>
                <span className="home-podcast-ranking__cover">
                  <PodcastArtwork src={podcast.coverImageUrl} source="podcast" loading="lazy" decoding="async" fallback={<Headphones size={24} />} />
                </span>
                <span className="home-podcast-ranking__meta"><b>{podcast.title}</b><small>{podcast.author || (isFa ? 'پادکست' : 'Podcast')}</small></span>
                <span className="home-podcast-ranking__rank-mark" aria-hidden="true">↗</span>
              </Link>
            ))}
          </div>
          <button type="button" className="home-podcast-ranking__arrow home-podcast-ranking__arrow--next" onClick={() => scrollRail(1)} aria-label={isFa ? 'موارد بعدی' : 'Scroll to next podcasts'}><ChevronRight size={19} /></button>
        </div>
      ) : <p className="home-podcast-ranking__empty">{emptyLabel}</p>}
    </section>
  );
}
