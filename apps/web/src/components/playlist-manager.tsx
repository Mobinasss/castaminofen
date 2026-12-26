'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Clock3, LoaderCircle, Play, Plus, Search, Share2, X } from 'lucide-react';
import Link from 'next/link';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { usePlayerStore, type PlayerTrack } from '@/lib/player-store';
import { useTranslations } from 'next-intl';
import { PodcastArtwork } from '@/components/podcast-artwork';

type Item = { id: string; position: number; episode: { id: string; title: string; slug: string; durationSeconds?: number | null; imageUrl?: string | null; podcast: { title: string; slug?: string; coverImageUrl?: string | null } } };
type Playlist = { id: string; title: string; description?: string | null; slug: string; visibility: 'PRIVATE' | 'UNLISTED' | 'PUBLIC'; items: Item[] };
type SearchEpisode = { id: string; title: string; slug: string; audioUrl: string | null; durationSeconds: number | null; imageUrl: string | null; description?: string | null; podcast: { title: string; slug: string; author?: string | null; coverImageUrl: string | null } };

function formatDuration(seconds?: number | null) {
  if (!seconds || !Number.isFinite(seconds)) return '—';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = Math.floor(seconds % 60);
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}` : `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function PlaylistManager({ locale, id }: { locale: 'en' | 'fa'; id: string }) {
  const t = useTranslations('playlistManager');
  
  const [data, setData] = useState<Playlist | null>(null);
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState('PRIVATE');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchEpisode[]>([]);
  const [searching, setSearching] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const currentTrackId = usePlayerStore((s) => s.track?.id);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const ready = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const searchGeneration = useRef(0);

  const load = useCallback(async () => {
    try {
      const playlist = await authenticatedRequest<Playlist>(`/listener/playlists/${id}`);
      setData(playlist);
      setTitle(playlist.title);
      setVisibility(playlist.visibility);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load playlist');
    }
  }, [id]);

  useEffect(() => { if (ready && user) void load(); }, [ready, user, load]);

  useEffect(() => {
    const normalized = query.trim();
    const generation = ++searchGeneration.current;
    if (normalized.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setResults([]);
    setSearching(true);
    const timer = window.setTimeout(() => {
      authenticatedRequest<{ items: SearchEpisode[] }>(`/catalog/episodes/search?q=${encodeURIComponent(normalized)}`)
        .then((response) => { if (searchGeneration.current === generation) setResults(response.items); })
        .catch((e: unknown) => { if (searchGeneration.current === generation) setError(e instanceof Error ? e.message : 'Episode search failed'); })
        .finally(() => { if (searchGeneration.current === generation) setSearching(false); });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function save() {
    if (!data) return;
    setBusy(true);
    setError('');
    try {
      await authenticatedRequest(`/listener/playlists/${id}`, { method: 'PATCH', body: JSON.stringify({ title, visibility }) });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save'); }
    finally { setBusy(false); }
  }

  async function addEpisode(episode: SearchEpisode) {
    setAddingId(episode.id);
    setError('');
    try {
      const added = await authenticatedRequest<{ id: string }>(`/listener/playlists/${id}/items`, { method: 'POST', body: JSON.stringify({ episodeId: episode.id }) });
      setData((current) => current ? { ...current, items: [...current.items, { id: added.id, position: current.items.length, episode: { id: episode.id, title: episode.title, slug: episode.slug, durationSeconds: episode.durationSeconds, imageUrl: episode.imageUrl, podcast: { title: episode.podcast.title, slug: episode.podcast.slug, coverImageUrl: episode.podcast.coverImageUrl } } }] } : current);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to add episode'); }
    finally { setAddingId(null); }
  }

  async function previewEpisode(episode: SearchEpisode) {
    if (!episode.audioUrl) { setError(t('audioIsNotAvailable')); return; }
    const track: PlayerTrack = { id: episode.id, title: episode.title, podcastTitle: episode.podcast.title, podcastSlug: episode.podcast.slug, author: episode.podcast.author, artworkUrl: episode.imageUrl || episode.podcast.coverImageUrl, audioUrl: episode.audioUrl, durationSeconds: episode.durationSeconds };
    try {
      await usePlayerStore.getState().loadTrack(track, { autoplay: true });
      if (usePlayerStore.getState().status === 'error') throw new Error(usePlayerStore.getState().error || 'Playback failed');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to preview episode'); }
  }

  async function remove(itemId: string) {
    try { await authenticatedRequest(`/listener/playlists/${id}/items/${itemId}`, { method: 'DELETE' }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to remove episode'); }
  }

  async function reorder(index: number, delta: number) {
    if (!data) return;
    const next = [...data.items];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const moving = next[index];
    const neighbor = next[target];
    if (!moving || !neighbor) return;
    next[index] = neighbor;
    next[target] = moving;
    setData({ ...data, items: next });
    try { await authenticatedRequest(`/listener/playlists/${id}/reorder`, { method: 'PATCH', body: JSON.stringify({ itemIds: next.map((item) => item.id) }) }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to reorder'); await load(); }
  }

  async function shareToFeed() {
    if (!data || visibility !== 'PUBLIC') return;
    setSharing(true); setError('');
    try {
      await authenticatedRequest(`/social/playlists/${id}/share`, { method: 'POST', body: JSON.stringify({ body: t('checkOutMyPublic') }) });
      window.alert(t('playlistSharedToYour'));
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to share playlist'); }
    finally { setSharing(false); }
  }

  async function removePlaylist() {
    if (!window.confirm(t('deleteThisPlaylist'))) return;
    try { await authenticatedRequest(`/listener/playlists/${id}`, { method: 'DELETE' }); window.location.href = `/${locale}/library`; }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to delete'); }
  }

  if (!ready) return <main className="listener-page">Loading…</main>;
  if (!user) return <main className="listener-page"><h1>{t('signInRequired')}</h1><Link href={`/${locale}/login`}>Sign in</Link></main>;

  const existingIds = new Set(data?.items.map((item) => item.episode.id) ?? []);
  return (
    <main className="listener-page playlist-workspace">
      <Link href={`/${locale}/library`} className="playlist-back-link">← {t('library')}</Link>
      <header className="listener-header"><div><span className="listener-eyebrow">{t('playlistWorkspace')}</span><h1>{data?.title ?? 'Playlist'}</h1><p className="listener-muted">{t('curateArrangeAndShare')}</p></div><span className="playlist-count-pill">{data?.items.length ?? 0} {t('episodes')}</span></header>
      {error && <p className="listener-error" role="alert">{error}</p>}

      <section className="listener-section playlist-settings-section">
        <div className="playlist-section-heading"><div><span className="listener-eyebrow">01 / {t('details')}</span><h2>{t('playlistSettings')}</h2></div></div>
        <div className="playlist-settings-grid"><label><span>{t('title')}</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label><label><span>{t('visibility')}</span><select value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="PRIVATE">{t('private')}</option><option value="UNLISTED">{t('unlisted')}</option><option value="PUBLIC">{t('public')}</option></select></label><div className="playlist-settings-actions"><button disabled={busy || !title.trim()} onClick={() => void save()}>{busy ? <LoaderCircle size={15} className="playlist-spin" /> : <Check size={15} />}{t('saveChanges')}</button>{visibility === 'PUBLIC' && <button className="playlist-quiet-action" disabled={sharing || busy || !data?.items.length} onClick={() => void shareToFeed()}><Share2 size={15} />{sharing ? (t('sharing')) : (t('shareToFeed'))}</button>}<button className="listener-danger" onClick={() => void removePlaylist()}>{t('deletePlaylist')}</button></div></div>
        {visibility !== 'PRIVATE' && data && <p className="listener-muted playlist-share-url">{t('shareLink')}<Link href={`/${locale}/playlists/${data.slug}`}>/{locale}/playlists/{data.slug}</Link></p>}
      </section>

      <section className="listener-section playlist-discovery-section">
        <div className="playlist-section-heading"><div><span className="listener-eyebrow">02 / {t('discovery')}</span><h2>{t('addFromTheCatalog')}</h2><p className="listener-muted">{t('searchByEpisodePodcast')}</p></div></div>
        <div className="playlist-search-box"><Search size={19} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchEpisodesPodcastsOr')} aria-label={t('searchCatalog')} />{query && <button type="button" aria-label={t('clearSearch')} onClick={() => setQuery('')}><X size={16} /></button>}</div>
        {searching && <p className="playlist-search-status"><LoaderCircle size={15} className="playlist-spin" />{t('searchingTheCatalog')}</p>}
        {!searching && query.trim().length > 0 && query.trim().length < 2 && <p className="listener-muted playlist-search-status">{t('enterAtLeastTwo')}</p>}
        {!searching && query.trim().length >= 2 && results.length === 0 && <div className="playlist-empty-search"><Search size={23} /><strong>{t('noEpisodesFound')}</strong><span>{t('tryAnotherSearchTerm')}</span></div>}
        <div className="playlist-search-results">{results.map((episode) => {
          const alreadyAdded = existingIds.has(episode.id);
          return <article className="playlist-search-result" key={episode.id}>
            <div className="playlist-result-art"><PodcastArtwork src={episode.imageUrl || episode.podcast.coverImageUrl} source="episode" loading="lazy" /></div>
            <div className="playlist-result-copy"><strong>{episode.title}</strong><span>{episode.podcast.title}{episode.podcast.author ? ` · ${episode.podcast.author}` : ''}</span><small><Clock3 size={12} />{formatDuration(episode.durationSeconds)}</small></div>
            <div className="playlist-result-actions"><button type="button" className="playlist-preview-action" disabled={!episode.audioUrl} onClick={() => void previewEpisode(episode)} aria-label={t('previewEpisode')}>{currentTrackId === episode.id ? <Check size={15} /> : <Play size={15} fill="currentColor" />}{t('preview')}</button><button type="button" className="playlist-add-action" disabled={alreadyAdded || addingId === episode.id} onClick={() => void addEpisode(episode)}>{addingId === episode.id ? <LoaderCircle size={15} className="playlist-spin" /> : alreadyAdded ? <Check size={15} /> : <Plus size={15} />}{alreadyAdded ? (t('added')) : (t('add'))}</button></div>
          </article>;
        })}</div>
      </section>

      <section className="listener-section playlist-order-section">
        <div className="playlist-section-heading"><div><span className="listener-eyebrow">03 / {t('playbackOrder')}</span><h2>{t('playlistEpisodes')}</h2><p className="listener-muted">{t('useTheArrowsTo')}</p></div></div>
        <div className="playlist-order-list">{data?.items.map((item, index) => <article className="playlist-order-item" key={item.id}><span className="playlist-order-index">{String(index + 1).padStart(2, '0')}</span><div className="playlist-order-art"><PodcastArtwork src={item.episode.imageUrl || item.episode.podcast.coverImageUrl} source="episode" loading="lazy" /></div><Link href={`/${locale}/episodes/${item.episode.id}`} className="playlist-order-copy"><strong>{item.episode.title}</strong><span>{item.episode.podcast.title}</span></Link><span className="playlist-order-duration">{formatDuration(item.episode.durationSeconds)}</span><div className="playlist-order-actions"><button aria-label={t('moveUp')} disabled={index === 0} onClick={() => void reorder(index, -1)}>↑</button><button aria-label={t('moveDown')} disabled={index === (data?.items.length ?? 0) - 1} onClick={() => void reorder(index, 1)}>↓</button><button className="playlist-remove-action" aria-label={t('removeEpisode')} onClick={() => void remove(item.id)}>×</button></div></article>)}
          {!data?.items.length && <div className="playlist-empty-search"><Plus size={23} /><strong>{t('yourPlaylistIsEmpty')}</strong><span>{t('searchTheCatalogAbove')}</span></div>}
        </div>
      </section>
    </main>
  );
}
