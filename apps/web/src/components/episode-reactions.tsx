'use client';

import { useEffect, useState } from 'react';
import { SmilePlus } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';

type Reaction = 'LIKE' | 'LOVE' | 'INSIGHTFUL' | 'LAUGH';
type Summary = { counts: Record<Reaction, number>; total: number; myReaction: Reaction | null };
const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const choices: { value: Reaction; emoji: string }[] = [
  { value: 'LIKE', emoji: '👍' },
  { value: 'LOVE', emoji: '❤️' },
  { value: 'INSIGHTFUL', emoji: '💡' },
  { value: 'LAUGH', emoji: '😂' }
];

export function EpisodeReactions({ episodeId, locale }: { episodeId: string; locale: 'fa' | 'en' }) {
  const t = useTranslations('episodeReactions');
  const fa = locale === 'fa';
  const user = useAuthStore((s) => s.user);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`${API}/social/episodes/${encodeURIComponent(episodeId)}/reactions`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Could not load reactions');
        const body = await response.json() as { data?: Summary };
        if (active && body.data) setSummary(body.data);
        if (active && user) {
          try { const mine = await authenticatedRequest<Summary>(`/social/episodes/${episodeId}/reaction`); if (active) setSummary(mine); } catch { /* summary remains public when session refresh is in progress */ }
        }
      } catch { if (active) setError(t('couldNotLoadReactions')); }
    })();
    return () => { active = false; };
  }, [episodeId, fa, user?.id]);
  async function choose(reaction: Reaction) {
    if (!user || busy) return;
    setBusy(true); setError('');
    const previous = summary;
    if (summary) {
      const counts = { ...summary.counts };
      if (summary.myReaction) counts[summary.myReaction] = Math.max(0, counts[summary.myReaction] - 1);
      if (summary.myReaction !== reaction) counts[reaction] += 1;
      setSummary({ counts, total: Object.values(counts).reduce((a, b) => a + b, 0), myReaction: summary.myReaction === reaction ? null : reaction });
    }
    try {
      const next = previous?.myReaction === reaction
        ? await authenticatedRequest<Summary>(`/social/episodes/${episodeId}/reaction`, { method: 'DELETE' })
        : await authenticatedRequest<Summary>(`/social/episodes/${episodeId}/reaction`, { method: 'POST', body: JSON.stringify({ reaction }) });
      setSummary(next);
      setOpen(false);
    } catch (e) {
      if (previous) setSummary(previous);
      setError(e instanceof Error ? e.message : (t('couldNotSaveReaction')));
    } finally { setBusy(false); }
  }
  return <div className="episode-reactions" role="group" aria-label={t('listenerReactions')}>
    <button type="button" className="episode-header-icon-action episode-reactions__trigger" aria-label={t('listenerReactions')} title={t('listenerReactions')} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(value => !value)}>
      <SmilePlus size={18}/><span>{summary?.total ?? 0}</span>
    </button>
    {open ? <div className="episode-reactions__panel" role="group" aria-label={t('listenerReactions')}>
      <div className="episode-reactions__heading"><strong>{t('listenerReactions')}</strong><span>{summary?.total ?? 0}</span></div>
      <div className="episode-reactions__choices">
        {choices.map((choice) => <button key={choice.value} type="button" disabled={!user || busy} aria-pressed={summary?.myReaction === choice.value} onClick={() => void choose(choice.value)} title={!user ? (t('signInToReact')) : undefined}>
          <span className="episode-reactions__emoji" aria-hidden="true">{choice.emoji}</span><b className="episode-reactions__count">{summary?.counts[choice.value] ?? 0}</b>
        </button>)}
      </div>
      {!user && <small>{t('signInToLeave')}</small>}
      {error && <small role="status">{error}</small>}
    </div> : null}
  </div>;
}
