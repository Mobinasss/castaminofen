'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpLeft, ArrowUpRight, ChevronLeft, ChevronRight, Headphones, Sparkles } from 'lucide-react';
import { PodcastArtwork } from '@/components/podcast-artwork';

type Podcast = { id: string; title: string; slug: string; description?: string | null | undefined; author?: string | null | undefined; coverImageUrl?: string | null | undefined; totalEpisodes: number };

/**
 * Hero منتخب پادکست‌ها؛ انیمیشن‌ها با Web Animations API و بدون وابستگی اجباری
 * به کتابخانه خارجی اجرا می‌شوند و با prefers-reduced-motion سازگارند.
 */
export function HomeFeaturedHero({ podcasts, locale, eyebrow, title, description, exploreLabel, detailLabel, intervalMs = 6500, slideCount = 8, selectedPodcastSlug = '', autoRotate = true }: {
  podcasts: Podcast[]; locale: 'fa' | 'en'; eyebrow: string; title: string; description: string; exploreLabel: string; detailLabel: string;
  intervalMs?: number; slideCount?: number; selectedPodcastSlug?: string; autoRotate?: boolean;
}) {
  const orderedPodcasts = selectedPodcastSlug ? [...podcasts].sort((a, b) => Number(b.slug === selectedPodcastSlug) - Number(a.slug === selectedPodcastSlug)) : podcasts;
  const items = orderedPodcasts.filter((podcast) => podcast.totalEpisodes > 0).slice(0, Math.max(1, Math.min(12, slideCount)));
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const current = items[active] ?? null;

  useEffect(() => {
    if (!autoRotate || paused || items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % items.length), Math.max(3000, Math.min(20000, intervalMs)));
    return () => window.clearInterval(timer);
  }, [items.length, paused, autoRotate, intervalMs]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const targets = stage.querySelectorAll<HTMLElement>('[data-hero-reveal]');
    targets.forEach((element, index) => {
      element.animate(
        [{ opacity: 0, transform: `translateY(${index % 2 ? 18 : 28}px) scale(.985)` }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
        { duration: 720, delay: index * 90, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' }
      );
    });
  }, [active]);

  const previous = () => setActive((index) => (index - 1 + items.length) % items.length);
  const next = () => setActive((index) => (index + 1) % items.length);
  const isFa = locale === 'fa';

  return (
    <section className="home-featured-hero" aria-label={title} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false); }}>
      <div className="home-featured-hero__glow home-featured-hero__glow--one"/><div className="home-featured-hero__glow home-featured-hero__glow--two"/>
      <div className="home-featured-hero__intro" data-hero-reveal>
        <span className="home-featured-hero__eyebrow"><Sparkles size={15}/>{eyebrow}</span>
        <h1>{title}</h1><p>{description}</p>
        <Link className="home-featured-hero__explore" href={`/${locale}/explore`}>{exploreLabel}{isFa?<ArrowUpLeft size={17}/>:<ArrowUpRight size={17}/>}</Link>
        <div className="home-featured-hero__index"><span>{String(current ? active + 1 : 0).padStart(2, '0')}</span><i/><span>{String(items.length).padStart(2, '0')}</span></div>
      </div>
      <div className="home-featured-hero__stage" ref={stageRef}>
        <div className="home-featured-hero__orbit home-featured-hero__orbit--a"/><div className="home-featured-hero__orbit home-featured-hero__orbit--b"/>
        <div className="home-featured-hero__art" data-hero-reveal key={current?.id ?? 'featured-empty'}>
          {current ? <Link href={`/${locale}/podcasts/${current.slug}`} aria-label={current.title} className="home-featured-hero__cover">
            <PodcastArtwork src={current.coverImageUrl} source="podcast" decoding="async" fallback={<span className="home-featured-hero__cover-fallback"><Headphones size={54}/><b>C.</b></span>} />
          </Link> : <div className="home-featured-hero__cover"><span className="home-featured-hero__cover-fallback"><Headphones size={54}/><b>C.</b></span></div>}
          {current ? <><div className="home-featured-hero__floating home-featured-hero__floating--top"><Headphones size={15}/><span>{current.totalEpisodes.toLocaleString(locale)} {isFa ? 'قسمت' : 'episodes'}</span></div>
          <div className="home-featured-hero__floating home-featured-hero__floating--bottom"><span className="home-featured-hero__sound-bars"><i/><i/><i/><i/><i/></span><span>{isFa ? 'در حال کشف' : 'DISCOVERING'}</span></div></> : null}
        </div>
        {current ? <div className="home-featured-hero__podcast" data-hero-reveal key={`${current.id}-copy`}>
          <span>{isFa ? 'پیشنهاد منتخب' : 'FEATURED PICK'}</span><h2>{current.title}</h2><p>{current.description?.slice(0, 130) || current.author || (isFa ? 'روایت‌هایی برای شنیدن، کشف و الهام گرفتن.' : 'Stories worth listening to, discovering and sharing.')}</p>
          <Link href={`/${locale}/podcasts/${current.slug}`}>{detailLabel}{isFa?<ArrowUpLeft size={15}/>:<ArrowUpRight size={15}/>}</Link>
        </div> : <div className="home-featured-hero__podcast" data-hero-reveal><span>CASTAMINOFEN</span><h2>{isFa ? 'به دنیای شنیدنی‌ها خوش آمدید' : 'Welcome to the world of listening'}</h2><p>{description}</p><Link href={`/${locale}/explore`}>{exploreLabel}{isFa?<ArrowUpLeft size={15}/>:<ArrowUpRight size={15}/>}</Link></div>}
        {items.length > 1 && <div className="home-featured-hero__controls"><button type="button" onClick={previous} aria-label={isFa ? 'پادکست قبلی' : 'Previous podcast'}><ChevronLeft size={18}/></button><div className="home-featured-hero__progress" aria-label={`${active + 1} / ${items.length}`}>{items.map((item, index) => <button type="button" key={item.id} aria-label={`${isFa ? 'پادکست' : 'Podcast'} ${index + 1}`} aria-current={index === active} onClick={() => setActive(index)}><i/></button>)}</div><button type="button" onClick={next} aria-label={isFa ? 'پادکست بعدی' : 'Next podcast'}><ChevronRight size={18}/></button></div>}
      </div>
    </section>
  );
}
