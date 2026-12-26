import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PodcastSubscriptionButton } from '@/components/listener-actions';
import { EpisodeCard } from '@/components/episode-card';
import { CategoryChips } from '@/components/category-chips';
import { ExpandableDescription } from '@/components/expandable-description';
import { ShareInMessageButton } from '@/components/share-in-message-button';
import { PodcastArtwork } from '@/components/podcast-artwork';

const API = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
type Podcast = {
  id: string;
  title: string;
  slug: string;
  description?: string | null | undefined;
  author?: string | null | undefined;
  coverImageUrl?: string | null | undefined;
  totalEpisodes: number;
  categories?: { category: { name: string; slug: string } }[];
  creator?: { profile?: { displayName: string; handle: string | null } | null } | null;
  episodes: { id: string; title: string; durationSeconds?: number | null | undefined; publishedAt?: string | null | undefined; imageUrl?: string | null | undefined }[];
};
const load = cache(async (slug: string): Promise<Podcast | null> => {
  const r = await fetch(`${API}/catalog/podcasts/${encodeURIComponent(slug)}`, { next: { revalidate: 15 } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Podcast request failed (${r.status})`);
  return (await r.json()).data ?? null;
});
export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale: locale === 'fa' ? 'fa' : 'en', namespace: 'podcastPage' });
  const p = await load(slug);
  return p
    ? { title: `${p.title} | Castaminofen`, description: p.description ?? t('listenTo', { title: p.title }), openGraph: { title: p.title, description: p.description ?? undefined, images: p.coverImageUrl ? [p.coverImageUrl] : [] } }
    : { title: t('notFound') };
}
export default async function PodcastPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const loc = locale === 'fa' ? 'fa' : 'en';
  setRequestLocale(loc);
  const t = await getTranslations('podcastPage');
  const p = await load(slug);
  const communityGroup = p ? await fetch(`${API}/groups/podcast/${encodeURIComponent(p.id)}`, { next: { revalidate: 15 } }).then(async response => response.ok ? (await response.json()).data as {id:string;name:string;_count:{members:number}} | null : null).catch(() => null) : null;
  if (!p) return <main className="listener-page"><h1>{t('notFound')}</h1><Link href={`/${locale}/explore`}>{t('explore')}</Link></main>;
  return (
    <main className="listener-page">
      <Link className="listener-back" href={`/${locale}/explore`}>{t('explore')}</Link>
      <header className="detail-header">
        <PodcastArtwork src={p.coverImageUrl} source="podcast" fallback={<div className="detail-placeholder">C.</div>} />
        <div>
          <span className="listener-eyebrow">{t('eyebrow')}</span>
          <h1>{p.title}</h1>
          {p.author ? <p>{p.author}</p> : null}
          {p.creator?.profile?.handle && <p><Link href={`/${locale}/creators/${p.creator.profile.handle}`}>{p.creator.profile.displayName}</Link></p>}
          {p.description ? <ExpandableDescription text={p.description} locale={loc} /> : null}
          <small>{t('episodesCount', { count: p.totalEpisodes })}</small>
          {p.categories?.length ? <div className="detail-categories"><CategoryChips label={t('categories')} previousLabel={loc === 'fa' ? 'دسته‌بندی‌های قبلی' : 'Previous categories'} nextLabel={loc === 'fa' ? 'دسته‌بندی‌های بعدی' : 'Next categories'} items={p.categories.map(({category}) => ({ id: category.slug, label: category.name, href: `/${locale}/explore?category=${encodeURIComponent(category.slug)}` }))} /></div> : null}
          <div className="detail-actions"><ShareInMessageButton title={p.title} href={`/${locale}/podcasts/${p.slug}`} locale={loc} compact={false} /><PodcastSubscriptionButton podcastId={p.id} locale={loc} /><a className="listener-secondary-action" href={`${(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '')}/api/v1/feeds/${p.slug}.xml`} target="_blank" rel="noreferrer">RSS</a>{communityGroup&&<Link className="listener-secondary-action" href={`/${locale}/groups/${communityGroup.id}`}>{t('community')} · {communityGroup._count.members}</Link>}</div>
        </div>
      </header>
      <section className="listener-section">
        <div className="podcast-episode-heading"><div><span className="listener-eyebrow">{t('library')}</span><h2>{t('allEpisodes')}</h2></div><span>{t('episodesCount', { count: p.totalEpisodes })}</span></div>
        <div className="podcast-episode-list">
          {p.episodes.map((e) => (
            <EpisodeCard
              key={e.id}
              locale={loc}
              episode={{
                id: e.id,
                title: e.title,
                durationSeconds: e.durationSeconds,
                publishedAt: e.publishedAt,
                imageUrl: e.imageUrl,
                podcast: { title: p.title, slug: p.slug, coverImageUrl: p.coverImageUrl, author: p.author }
              }}
            />
          ))}
        </div>
        {!p.episodes.length && <p className="listener-muted">{t('noEpisodes')}</p>}
      </section>
    </main>
  );
}
