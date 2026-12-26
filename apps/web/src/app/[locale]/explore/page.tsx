import type { Metadata } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { catalogGet, type CatalogCategory, type CatalogEpisode, type CatalogPlaylist, type CatalogPodcast } from '@/lib/catalog';
import { PodcastCard } from '@/components/podcast-card';
import { EpisodeCard } from '@/components/episode-card';
import { SocialDiscovery } from '@/components/social-discovery';
import { DiscoveryHero } from '@/components/discovery-hero';
import { CategoryChips } from '@/components/category-chips';
import { PageSectionSlot } from '@/components/page-section-slot';
import { getTranslations, setRequestLocale } from 'next-intl/server';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale === 'fa' ? 'fa' : 'en', namespace: 'pageExplore' });
  return { title: t('metaTitle'), description: t('metaDescription') };
}

export default async function ExplorePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; category?: string }> }) {
  const t = await getTranslations('pageExplore');
  const { locale } = await params;
  setRequestLocale(locale === 'fa' ? 'fa' : 'en');
  const { q, category } = await searchParams;
  
  const loc = locale === 'fa' ? 'fa' : 'en';
  const [podcasts, episodes, featured, categories, trending, publicPlaylists, popular] = await Promise.all([
    catalogGet<{ items: CatalogPodcast[] }>(`/catalog/podcasts?limit=24${q ? `&q=${encodeURIComponent(q)}` : ''}${category ? `&category=${encodeURIComponent(category)}` : ''}`, { items: [] }),
    catalogGet<{ items: CatalogEpisode[] }>('/catalog/episodes/latest?limit=12', { items: [] }),
    catalogGet<CatalogPodcast[]>('/catalog/podcasts/featured?limit=8', []),
    catalogGet<CatalogCategory[]>('/catalog/categories', []),
    catalogGet<{ items: CatalogEpisode[] }>('/catalog/episodes/trending?limit=8', { items: [] }),
    catalogGet<CatalogPlaylist[]>('/catalog/playlists', []),
    catalogGet<CatalogPodcast[]>('/catalog/podcasts/popular?limit=8', [])
  ]);
  const list = podcasts.items ?? [];
  const latest = episodes.items ?? [];
  const trendingItems = trending.items ?? [];
  const featuredSet = q || category ? list : (featured.length ? featured : list.filter((p) => p.totalEpisodes > 0).slice(0, 8));

  return (
    <main className="listener-page">
      <PageSectionSlot locale={loc} pageKey="explore" slot="top" />
      <header className="listener-header">
        <div>
          <span className="listener-eyebrow">{t('discoverSomethingNew')}</span>
          <h1>{q ? (t('searchResults')) : (t('explorePodcasts'))}</h1>
          <p>{t('storiesIdeasAndConversations')}</p>
        </div>
        <Link className="listener-action" href={`/${locale}/library`}>{t('myLibrary')}</Link>
      </header>
      <form className="explore-search" action={`/${locale}/explore`}>
        <label htmlFor="q">{t('searchPodcasts')}</label>
        <div>
          <input id="q" name="q" className="ui-input" defaultValue={q ?? ''} placeholder={t('podcastCreatorOrTopic')} />
          <button type="submit" className="explore-search-icon-button" aria-label={t('search')} title={t('search')}><Search size={19} aria-hidden="true" /></button>
        </div>
      </form>
      <CategoryChips label={t('categories')} previousLabel={loc === 'fa' ? 'دسته‌بندی‌های قبلی' : 'Previous categories'} nextLabel={loc === 'fa' ? 'دسته‌بندی‌های بعدی' : 'Next categories'} items={[{ id: 'all', label: t('all'), href: `/${locale}/explore`, selected: !category }, ...categories.map((item) => ({ id: item.id, label: item.name, href: `/${locale}/explore?category=${encodeURIComponent(item.slug)}`, selected: category === item.slug }))]} />
      {!q && !category ? <DiscoveryHero podcasts={q || category ? featuredSet : (popular.length ? popular : featuredSet)} locale={loc} /> : null}
      <section className="listener-section">
        <div className="listener-section-title"><div><span>{t('editorialPicks')}</span><h2>{t('featuredPodcasts')}</h2></div></div>
        <div className="media-rail">{featuredSet.map((p) => <PodcastCard key={p.id} podcast={p} locale={loc} />)}</div>
        {!list.length && <div className="listener-empty"><h3>{t('theCatalogIsGetting')}</h3><p>{t('podcastsWillAppearHere')}</p></div>}
      </section>
      <section className="listener-section">
        <div className="listener-section-title"><div><span>{t('basedOnRealListening')}</span><h2>{t('trendingEpisodes')}</h2></div></div>
        <div className="media-rail media-rail--episodes">{trendingItems.map((e) => <EpisodeCard key={e.id} episode={e} locale={loc} />)}</div>
        {!trendingItems.length && <p className="listener-muted">{t('trendingAppearsOnceVerified')}</p>}
      </section>
      <section className="listener-section">
        <div className="listener-section-title"><div><span>{t('madeByListeners')}</span><h2>{t('publicPlaylists')}</h2></div></div>
        <div className="media-rail media-rail--creators">
          {publicPlaylists.map((p) => (
            <Link key={p.id} href={`/${locale}/playlists/${p.slug}`} className="playlist-card">
              <strong>{p.title}</strong>
              <span>{t('playlistMeta', { count: p._count.items, name: p.user.profile?.displayName ?? t('listener') })}</span>
            </Link>
          ))}
        </div>
        {!publicPlaylists.length && <p className="listener-muted">{t('noPublicPlaylistsHave')}</p>}
      </section>
      <SocialDiscovery locale={locale} />
      <section className="listener-section">
        <div className="listener-section-title"><div><span>{t('justPublished')}</span><h2>{t('latestEpisodes')}</h2></div></div>
        <div className="discovery-new-ticker"><div className="discovery-new-ticker__track">{[...latest, ...latest].map((e, index) => index < latest.length ? <EpisodeCard key={`${e.id}-${index}`} episode={e} locale={loc} /> : <div key={`${e.id}-${index}`} aria-hidden="true" inert><EpisodeCard episode={e} locale={loc} /></div>)}</div></div>
        {!latest.length && <p className="listener-muted">{t('noRecentEpisodesYet')}</p>}
      </section>
      <PageSectionSlot locale={loc} pageKey="explore" slot="bottom" />
    </main>
  );
}
