import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EpisodeFavoriteButton, EpisodePlayButton } from '@/components/listener-actions';
import { EpisodeCommunity } from '@/components/episode-community';
import { EpisodeReactions } from '@/components/episode-reactions';
import { ShareInMessageButton } from '@/components/share-in-message-button';
import { ExpandableDescription } from '@/components/expandable-description';
import { PodcastArtwork } from '@/components/podcast-artwork';
const API = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
type Episode = {
  title: string;
  description?: string | null | undefined;
  audioUrl?: string | null | undefined;
  durationSeconds?: number | null | undefined;
  imageUrl?: string | null | undefined;
  podcast: { title: string; slug: string; coverImageUrl?: string | null | undefined; author?: string | null | undefined };
};
const load = cache(async (id: string): Promise<Episode | null> => {
  const r = await fetch(`${API}/catalog/episodes/${encodeURIComponent(id)}`, { next: { revalidate: 15 } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Episode request failed (${r.status})`);
  return (await r.json()).data ?? null;
});
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale: locale === 'fa' ? 'fa' : 'en', namespace: 'episodePage' });
  const e = await load(id);
  return e
    ? { title: `${e.title} | Castaminofen`, description: e.description ?? t('listenTo', { title: e.title }), openGraph: { title: e.title, description: e.description ?? undefined, images: e.imageUrl ? [e.imageUrl] : [] } }
    : { title: t('notFound') };
}
export default async function EpisodePage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { locale, id } = await params;
  const query = await searchParams;
  const requestedStart = query.t && /^\d+$/.test(query.t) ? Number(query.t) : undefined;
  const loc = locale === 'fa' ? 'fa' : 'en';
  setRequestLocale(loc);
  const t = await getTranslations('episodePage');
  const e = await load(id);
  if (!e) return <main className="listener-page"><h1>{t('notFound')}</h1><Link href={`/${locale}/explore`}>{t('explore')}</Link></main>;
  const art = e.imageUrl || e.podcast.coverImageUrl;
  return (
    <main className="listener-page">
      <Link className="listener-back" href={`/${locale}/podcasts/${e.podcast.slug}`}>{t('backToPodcast', { podcast: e.podcast.title })}</Link>
      <header className="detail-header">
        <PodcastArtwork src={art} source="episode" fallback={<div className="detail-placeholder">♫</div>} />
        <div>
          <span className="listener-eyebrow">{t('eyebrow')}</span>
          <h1>{e.title}</h1>
          <p>{[e.podcast.title, e.podcast.author].filter(Boolean).join(' · ')}</p>
          {e.description ? <ExpandableDescription text={e.description} locale={loc} /> : null}
          <div className="detail-actions episode-detail-actions"><ShareInMessageButton title={e.title} href={`/${locale}/episodes/${id}`} locale={loc} /><EpisodeFavoriteButton episodeId={id} locale={loc} compact />{e.audioUrl ? <EpisodePlayButton episodeId={id} audioUrl={e.audioUrl} durationSeconds={e.durationSeconds} locale={loc} title={e.title} podcastTitle={e.podcast.title} podcastSlug={e.podcast.slug} artworkUrl={art} author={e.podcast.author} startAtSeconds={requestedStart !== undefined && requestedStart <= (e.durationSeconds ?? Number.MAX_SAFE_INTEGER) ? requestedStart : undefined} /> : null}<EpisodeReactions episodeId={id} locale={loc} /></div>
        </div>
      </header>
      {!e.audioUrl ? <p className="listener-muted">{t('noAudio')}</p> : null}
      <EpisodeCommunity episodeId={id} locale={loc} durationSeconds={e.durationSeconds} podcastAuthor={e.podcast.author} />
    </main>
  );
}
