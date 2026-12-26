'use client';
import { useEffect, useState } from 'react';
import { Check, LoaderCircle, Save } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useTranslations } from 'next-intl';
type Category = { id: string; name: string; slug: string };
export function ProfileInterestsEditor({}: { locale: 'fa' | 'en' }) {
  const t = useTranslations('profileInterestsEditor');
  
  const [available, setAvailable] = useState<Category[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => { let active = true; authenticatedRequest<{ available: Category[]; selected: Category[] }>('/social/me/interests').then((data) => { if (!active) return; setAvailable(data.available); setSelected(data.selected.map((x) => x.id)); }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : 'Unable to load interests'); }).finally(() => { if (active) setReady(true); }); return () => { active = false; }; }, []);
  function toggle(id: string) { setSaved(false); setSelected((old) => old.includes(id) ? old.filter((x) => x !== id) : old.length < 30 ? [...old, id] : old); }
  async function save() { setBusy(true); setError(''); setSaved(false); try { const data = await authenticatedRequest<{ selected: Category[] }>('/social/me/interests', { method: 'PUT', body: JSON.stringify({ categoryIds: selected }) }); setSelected(data.selected.map((x) => x.id)); setSaved(true); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save interests'); } finally { setBusy(false); } }
  return <section className="profile-interest-editor"><div><h3>{t('myListeningInterests')}</h3><p>{t('chooseUpTo30')}</p></div>{!ready ? <p>{t('loading')}</p> : <div className="profile-interest-chips">{available.map((item) => <button key={item.id} type="button" className={selected.includes(item.id) ? 'is-selected' : ''} aria-pressed={selected.includes(item.id)} disabled={busy} onClick={() => toggle(item.id)}>{selected.includes(item.id) ? <Check size={13} /> : null}{item.name}</button>)}</div>}<div className="profile-editor-actions"><button type="button" disabled={!ready || busy} onClick={() => void save()}>{busy ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}{t('saveInterests')}</button>{saved ? <small role="status">{t('interestsSaved')}</small> : null}{error ? <small className="profile-save-error" role="alert">{error}</small> : null}</div></section>;
}
