'use client';

import { useState } from 'react';
import { Check, ListPlus, LoaderCircle, Plus, X } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';

type PlaylistOption = { id: string; title: string };
type LibraryResponse = { playlists: { id: string; title: string }[] };

export function AddToPlaylistButton({ episodeId, compact = false }: { episodeId: string; locale: 'fa' | 'en'; compact?: boolean }) {
  const t = useTranslations('addToPlaylistButton');
  
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PlaylistOption[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function show() {
    if (!user) { setError(t('signInToUse')); setOpen(true); return; }
    setOpen(true); setLoading(true); setError(''); setMessage('');
    try {
      const library = await authenticatedRequest<LibraryResponse>('/listener/library');
      setItems(library.playlists ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load playlists'); }
    finally { setLoading(false); }
  }
  async function create() {
    if (!newTitle.trim()) return;
    setBusy(true); setError('');
    try {
      const created = await authenticatedRequest<{ id: string; title: string }>('/listener/playlists', { method: 'POST', body: JSON.stringify({ title: newTitle.trim(), visibility: 'PRIVATE' }) });
      setItems((current) => [...current, created]);
      setSelected((current) => [...current, created.id]);
      setNewTitle('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create playlist'); }
    finally { setBusy(false); }
  }
  async function addSelected() {
    if (!selected.length) return;
    setBusy(true); setError('');
    try {
      const results = await Promise.allSettled(selected.map((id) => authenticatedRequest(`/listener/playlists/${id}/items`, { method: 'POST', body: JSON.stringify({ episodeId }) })));
      const added = results.filter((result) => result.status === 'fulfilled').length;
      const failed = results.length - added;
      if (!added) throw new Error(t('theEpisodeCouldNot'));
      setMessage(`${t('addedToPlaylists', { added })}${failed ? t('addedFailedSuffix', { failed }) : ''}.`);
      window.setTimeout(() => setOpen(false), 900);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to add episode'); }
    finally { setBusy(false); }
  }

  return <>
    <button type="button" className={compact ? 'player-chip player-icon-only' : 'card-action'} aria-label={t('addToPlaylist')} title={t('addToPlaylist')} onClick={() => void show()}><ListPlus size={compact ? 14 : 16} /></button>
    {open ? <div className="playlist-picker-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <section className="playlist-picker" role="dialog" aria-modal="true" aria-label={t('addToPlaylist')}>
        <header><strong>{t('addToPlaylist')}</strong><button type="button" onClick={() => setOpen(false)} aria-label={t('close')}><X size={18}/></button></header>
        {loading ? <p><LoaderCircle className="playlist-spin" size={16}/> {t('loadingPlaylists')}</p> : <div className="playlist-picker-list">
          {items.map((item) => <label key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={(e) => setSelected((current) => e.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))}/><span>{item.title}</span></label>)}
          {!items.length ? <p>{t('youHaveNoPlaylists')}</p> : null}
        </div>}
        <form className="playlist-picker-create" onSubmit={(e) => { e.preventDefault(); void create(); }}><input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={120} placeholder={t('newPlaylistName')}/><button type="submit" disabled={busy || !newTitle.trim()}><Plus size={15}/>{t('create')}</button></form>
        {error ? <p className="listener-error" role="alert">{error}</p> : null}
        {message ? <p className="listener-success" role="status"><Check size={15}/> {message}</p> : null}
        <footer><button type="button" className="listener-secondary-action" onClick={() => setOpen(false)}>{t('cancel')}</button><button type="button" className="listener-action" disabled={busy || !selected.length} onClick={() => void addSelected()}>{busy ? <LoaderCircle size={15} className="playlist-spin"/> : <Check size={15}/>} {t('addSelected')}</button></footer>
      </section>
    </div> : null}
  </>;
}
