import Link from 'next/link';
import { AudioLines, Headphones } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { catalogGet, DEFAULT_HOME_HERO, type CatalogCategory, type CatalogEpisode, type CatalogPlaylist, type CatalogPodcast, type HomeHeroResponse } from '@/lib/catalog';
import { PodcastCard } from '@/components/podcast-card';
import { EpisodeCard } from '@/components/episode-card';
import { HomePersonal } from '@/components/home-personal';
import { HomeFeaturedHero } from '@/components/home-featured-hero';
import { HomePodcastBillboard } from '@/components/home-podcast-billboard';
import { CategoryChips } from '@/components/category-chips';
import { PageSectionSlot } from '@/components/page-section-slot';
import { formatCount } from '@/lib/format';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const tx = await getTranslations('pageHome');
  const { locale } = await params;
  const t = await getTranslations();
  
  const loc = locale === 'fa' ? 'fa' : 'en';
  const [featured, allPodcasts, latest, trending, categories, publicPlaylists, homeHero] = await Promise.all([
    catalogGet<CatalogPodcast[]>('/catalog/podcasts/featured?limit=8', []),
    catalogGet<{ items: CatalogPodcast[] }>('/catalog/podcasts?limit=12', { items: [] }),
    catalogGet<{ items: CatalogEpisode[] }>('/catalog/episodes/latest?limit=8', { items: [] }),
    catalogGet<{ items: CatalogEpisode[] }>('/catalog/episodes/trending?limit=8', { items: [] }),
    catalogGet<CatalogCategory[]>('/catalog/categories', []),
    catalogGet<CatalogPlaylist[]>('/catalog/playlists', []),
    catalogGet<HomeHeroResponse>('/catalog/home-hero', DEFAULT_HOME_HERO, 0)
  ]);
  const popularPodcasts = homeHero.popularPodcasts ?? [];
  const homePodcasts = featured.length ? featured : (popularPodcasts.length ? popularPodcasts : (allPodcasts.items ?? []));
  const classicHeroPodcasts = homeHero.classicSelectedPodcast
    ? [homeHero.classicSelectedPodcast, ...homePodcasts.filter((podcast) => podcast.id !== homeHero.classicSelectedPodcast?.id)]
    : homePodcasts;
  const featuredLead = homePodcasts[0];
  const featuredRest = homePodcasts.slice(1, 5);
  const creators = Array.from(new Map((allPodcasts.items ?? []).filter((p) => p.author).map((p) => [p.author!, p])).values()).slice(0, 8);

  return (
    <>
      {homeHero.settings.mode === 'billboard' ? (
        <HomePodcastBillboard
          popularPodcasts={popularPodcasts}
          sponsoredPodcasts={homeHero.sponsoredPodcasts ?? []}
          locale={loc}
          intervalMs={homeHero.settings.billboardIntervalMs}
          autoRotate={homeHero.settings.autoRotate}
          title={loc === 'fa' ? 'پادکست‌هایی که نباید از دست بدهید' : 'The podcasts worth your time'}
          description={loc === 'fa' ? 'بر اساس زمان شنیدن واقعی مخاطبان، به‌روز شده و منتخب تیم کستامینوفن.' : 'Ranked by real listening time and curated by the Castaminofen team.'}
          exploreLabel={t('home.explore')}
          detailLabel={tx('viewAll')}
          sponsoredLabel={loc === 'fa' ? 'پیشنهاد ویژه' : 'SPONSORED'}
          popularLabel={loc === 'fa' ? '۱۰ پادکست پرشنونده' : 'TOP 10 MOST LISTENED'}
          emptyLabel={loc === 'fa' ? 'با شروع شنیدن پادکست‌ها، این بیلبورد کامل می‌شود.' : 'This billboard will fill up as listening activity grows.'}
        />
      ) : (
        <HomeFeaturedHero
          podcasts={classicHeroPodcasts}
          locale={loc}
          eyebrow={t('home.eyebrow')}
          title={t('home.title').replace('\n', ' ')}
          description={t('home.description')}
          exploreLabel={t('home.explore')}
          detailLabel={tx('viewAll')}
          intervalMs={homeHero.settings.classicIntervalMs}
          slideCount={homeHero.settings.classicSlideCount}
          selectedPodcastSlug={homeHero.settings.classicSelectedPodcastSlug}
          autoRotate={homeHero.settings.autoRotate}
        />
      )}

      <PageSectionSlot locale={loc} pageKey="home" slot="top" />
      <PageSectionSlot locale={loc} pageKey="home" slot="after-hero" />

      <HomePersonal locale={loc} />

      <section className="section-block">
        <div className="section-heading">
          <div>
            <div className="eyebrow muted">{tx('curatedForYou')}</div>
            <h2>{t('home.featured')}</h2>
            <p>{t('home.featuredDescription')}</p>
          </div>
          <Link href={`/${locale}/explore`} className="section-count">{tx('viewAll')} ↗</Link>
        </div>
        {featuredLead ? (
          <div className="home-featured">
            <PodcastCard podcast={featuredLead} locale={loc} variant="featured" />
            {featuredRest.length ? <div className="media-rail">{featuredRest.map((p) => <PodcastCard key={p.id} podcast={p} locale={loc} />)}</div> : null}
          </div>
        ) : (
          <div className="feature-panel">
            <div className="feature-symbol"><AudioLines size={30} /></div>
            <div className="feature-text">
              <span className="feature-kicker">{tx('theCastaminofenEdit')}</span>
              <h3>{t('home.comingSoon')}</h3>
              <p>{tx('featuredPodcastsWillAppear')}</p>
            </div>
            <div className="feature-decoration">C.</div>
          </div>
        )}
      </section>

      <section className="section-block">
        <div className="section-heading compact">
          <div>
            <div className="eyebrow muted">{tx('basedOnRealListening')}</div>
            <h2>{tx('trendingEpisodes')}</h2>
          </div>
          <Link href={`/${locale}/explore`} className="section-count">{tx('explore')} ↗</Link>
        </div>
        {trending.items?.length ? (
          <div className="media-rail media-rail--episodes">{trending.items.map((e) => <EpisodeCard key={e.id} episode={e} locale={loc} />)}</div>
        ) : (
          <div className="empty-state"><p>{tx('trendingAppearsOnceVerified')}</p></div>
        )}
      </section>

      <section className="section-block recent-block">
        <div className="section-heading compact">
          <div>
            <div className="eyebrow muted">{tx('freshFromTheFeed')}</div>
            <h2>{t('home.recent')}</h2>
          </div>
          <Link href={`/${locale}/explore`} className="section-count">{tx('explore')} ↗</Link>
        </div>
        {latest.items?.length ? (
          <div className="media-rail media-rail--episodes">{latest.items.map((e) => <EpisodeCard key={e.id} episode={e} locale={loc} />)}</div>
        ) : (
          <div className="empty-state"><div className="empty-icon"><Headphones size={22} /></div><p>{t('home.empty')}</p></div>
        )}
      </section>

      {categories.length ? (
        <section className="section-block">
          <div className="section-heading compact">
            <div>
              <div className="eyebrow muted">{tx('topics')}</div>
              <h2>{tx('categories')}</h2>
            </div>
          </div>
          <CategoryChips label={tx('categories')} previousLabel={loc === 'fa' ? 'دسته‌بندی‌های قبلی' : 'Previous categories'} nextLabel={loc === 'fa' ? 'دسته‌بندی‌های بعدی' : 'Next categories'} items={categories.map((category) => ({ id: category.id, label: category.name, href: `/${locale}/explore?category=${encodeURIComponent(category.slug)}` }))} />
        </section>
      ) : null}

      <section className="section-block">
        <div className="section-heading compact">
          <div>
            <div className="eyebrow muted">{tx('madeByListeners')}</div>
            <h2>{tx('curatedPlaylists')}</h2>
          </div>
          <Link href={`/${locale}/explore`} className="section-count">{tx('viewAll')} ↗</Link>
        </div>
        {publicPlaylists.length ? (
          <div className="media-rail media-rail--creators">
            {publicPlaylists.map((p) => (
              <Link key={p.id} href={`/${locale}/playlists/${p.slug}`} className="playlist-card">
                <strong>{p.title}</strong>
                <small>{formatCount(p._count.items, locale)} {tx('episodes')} · {p.user.profile?.displayName ?? (tx('listener'))}</small>
              </Link>
            ))}
          </div>
        ) : (
          <div className="empty-state"><p>{tx('noPublicPlaylistsHave')}</p></div>
        )}
      </section>

      {creators.length ? (
        <section className="section-block">
          <div className="section-heading compact">
            <div>
              <div className="eyebrow muted">{tx('voicesToFollow')}</div>
              <h2>{tx('popularCreators')}</h2>
            </div>
            <Link href={`/${locale}/explore`} className="section-count">{tx('viewAll')} ↗</Link>
          </div>
          <div className="media-rail media-rail--creators">
            {creators.map((p) => (
              <Link key={p.id} href={`/${locale}/explore?q=${encodeURIComponent(p.author ?? '')}`} className="creator-chip">
                <strong>{p.author}</strong>
                <small>{p.title}</small>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      <PageSectionSlot locale={loc} pageKey="home" slot="bottom" />
    </>
  );
}
