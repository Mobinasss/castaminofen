'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Play } from 'lucide-react';
import { PodcastSubscriptionButton } from '@/components/listener-actions';
import { ShareInMessageButton } from '@/components/share-in-message-button';
import { MediaMenu } from '@/components/media-menu';
import { formatCount } from '@/lib/format';
import { usePlayerStore } from '@/lib/player-store';
import type { CatalogPodcast } from '@/lib/catalog';
import { useTranslations } from 'next-intl';
import { PodcastArtwork } from '@/components/podcast-artwork';

type Variant = 'vertical' | 'featured' | 'compact' | 'skeleton';

export function PodcastCard({
  podcast,
  locale,
  variant = 'vertical'
}: {
  podcast?: CatalogPodcast;
  locale: 'en' | 'fa';
  variant?: Variant;
}) {
  const t = useTranslations('podcastCard');
  
  const [playError, setPlayError] = useState('');
  const [playingRequest, setPlayingRequest] = useState(false);
  if (variant === 'skeleton' || !podcast) {
    return <span className={`ui-skeleton card-skeleton${variant === 'compact' ? ' card-skeleton--row' : ''}`} role="status" aria-label={t('loading')} />;
  }

  const href = `/${locale}/podcasts/${podcast.slug}`;
  const playFirstEpisode = async () => {
    if (playingRequest) return;
    setPlayingRequest(true);
    setPlayError('');
    try {
      const api = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
      const response = await fetch(`${api}/catalog/podcasts/${encodeURIComponent(podcast.slug)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(t('unableToLoadPodcast'));
      const payload = await response.json() as { data?: { episodes?: { id: string; title: string; durationSeconds?: number | null; imageUrl?: string | null }[] } };
      const episode = payload.data?.episodes?.[0];
      if (!episode) {
        setPlayError(t('thisPodcastHasNo'));
        return;
      }
      await usePlayerStore.getState().playById(episode.id, {
        title: episode.title, podcastTitle: podcast.title, podcastSlug: podcast.slug,
        artworkUrl: episode.imageUrl || podcast.coverImageUrl || undefined,
        author: podcast.author || undefined, durationSeconds: episode.durationSeconds ?? undefined
      });
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : (t('unableToStartPlayback')));
    } finally { setPlayingRequest(false); }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${href}`);
    } catch {
      /* clipboard may be unavailable */
    }
  };

  return (
    <article className={`podcast-card-v${variant === 'featured' ? ' podcast-card-v--featured' : ''}${variant === 'compact' ? ' podcast-card-v--compact' : ''}`}>
      <Link href={href} className="podcast-card-v__art" aria-hidden={false}>
        <PodcastArtwork src={podcast.coverImageUrl} source="podcast" loading="lazy" decoding="async" />
      </Link>
      <div className="podcast-card-v__body">
        <Link href={href}><h3 className="podcast-card-v__title">{podcast.title}</h3></Link>
        <p className="podcast-card-v__meta">{podcast.author || (t('unknownCreator'))}</p>
        <p className="podcast-card-v__meta">{formatCount(podcast.totalEpisodes, locale)} {t('episodes')}</p>
        <div className="card-actions">
          <button type="button" className="card-action card-action--play" aria-label={t('play', { title: podcast.title })} aria-busy={playingRequest} disabled={playingRequest} onClick={() => void playFirstEpisode()}>
            <Play size={16} className="icon-flip" fill="currentColor" />
          </button>
          <PodcastSubscriptionButton podcastId={podcast.id} locale={locale} compact />
          <ShareInMessageButton title={podcast.title} href={href} locale={locale} />
          <MediaMenu
            locale={locale}
            items={[
              { label: t('openPodcast'), onSelect: () => { window.location.href = href; } },
              { label: t('copyLink'), onSelect: () => { void copy(); } }
            ]}
          />
        </div>
        {playError ? <p className="listener-error" role="status">{playError}</p> : null}
      </div>
    </article>
  );
}
