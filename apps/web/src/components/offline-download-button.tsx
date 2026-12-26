'use client';
import { useState } from 'react';
import { Check, Download } from 'lucide-react';
import { downloadEpisodeOffline, isEpisodeAvailableOffline } from '@/lib/offline-audio';
import { useTranslations } from 'next-intl';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
export function OfflineDownloadButton({ episode }: { episode: { id: string; title: string; podcastTitle: string; podcastSlug: string; artworkUrl?: string | null; author?: string | null; durationSeconds?: number | null }; locale: 'fa' | 'en' }) {
  const t = useTranslations('offlineDownloadButton');
  
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  async function save() {
    if (busy || ready) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API}/catalog/episodes/${episode.id}`);
      if (!response.ok) throw new Error(t('unableToLoadEpisode'));
      const body = await response.json() as { data?: { audioUrl?: string } };
      const audioUrl = body.data?.audioUrl;
      if (!audioUrl) throw new Error(t('audioIsNotAvailable'));
      if (await isEpisodeAvailableOffline(audioUrl)) { setReady(true); return; }
      await downloadEpisodeOffline({ ...episode, audioUrl }, (state) => setProgress(state.percent));
      setReady(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Download failed'); }
    finally { setBusy(false); setProgress(null); }
  }
  const label = t('downloadForOfflineListening');
  return <span className="offline-download-wrap"><button type="button" className={`card-action offline-download-ring${ready ? ' is-on' : ''}`} disabled={busy || ready} aria-label={busy ? `${label} ${progress ?? 0}%` : label} title={label} onClick={() => void save()}>{ready ? <Check size={15}/> : <Download size={15} />}{busy ? <svg className={`player-download-ring-svg${progress === null ? ' is-indeterminate' : ''}`} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" pathLength="100" style={{strokeDasharray:100,strokeDashoffset:`${100-(progress??28)}`}}/></svg> : null}</button>{error ? <span className="offline-download-error" role="alert">{error}</span> : null}</span>;
}
