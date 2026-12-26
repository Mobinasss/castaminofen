'use client';

import { useState } from 'react';
import { LoaderCircle, Search, Send, Share2, X, Check } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';

type Person = { id: string; displayName: string; handle: string | null; avatarKey?: string | null };

export function ShareInMessageButton({ title, href, locale, compact = true, className }: { title: string; href: string; locale: 'fa' | 'en'; compact?: boolean; className?: string }) {
  const fa = locale === 'fa';
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  async function search(value: string) {
    setQuery(value); setError(''); setNotice('');
    if (value.trim().length < 2) { setPeople([]); return; }
    setLoading(true);
    try {
      const result = await authenticatedRequest<{ users: Person[] }>(`/social/search?q=${encodeURIComponent(value.trim())}&limit=12`);
      setPeople(result.users ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : (fa ? 'جست‌وجو انجام نشد.' : 'Search failed.')); }
    finally { setLoading(false); }
  }
  async function sendTo(person: Person) {
    if (sending) return;
    setSending(person.id); setError(''); setNotice('');
    const url = `${window.location.origin}${href}`;
    const message = `${title}\n${url}`;
    try {
      const result = await authenticatedRequest<{ requestRequired: boolean; conversationId?: string }>('/messages/requests', {
        method: 'POST', body: JSON.stringify({ recipientId: person.id, message })
      });
      if (result.conversationId) {
        await authenticatedRequest(`/messages/conversations/${encodeURIComponent(result.conversationId)}/messages`, { method: 'POST', body: JSON.stringify({ body: message }) });
      }
      setNotice(result.requestRequired ? (fa ? 'پیوند همراه درخواست گفتگو ارسال شد.' : 'Link sent with your chat request.') : (fa ? 'در پیام ارسال شد.' : 'Sent in a message.'));
    } catch (e) { setError(e instanceof Error ? e.message : (fa ? 'ارسال پیام ناموفق بود.' : 'Could not send message.')); }
    finally { setSending(''); }
  }
  return <>
    <button type="button" className={className ?? (compact ? 'episode-header-icon-action' : 'listener-secondary-action')} aria-label={fa ? 'ارسال در پیام' : 'Send in a message'} title={fa ? 'ارسال در پیام' : 'Send in a message'} onClick={() => { setOpen(true); setNotice(''); setError(''); }}>
      <Share2 size={16}/>{compact ? null : (fa ? 'ارسال در پیام' : 'Send in a message')}
    </button>
    {open ? <div className="share-message-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <section className="share-message-dialog" role="dialog" aria-modal="true" aria-label={fa ? 'ارسال در پیام' : 'Send in a message'}>
        <header><div><strong>{fa ? 'ارسال برای کاربر' : 'Send to a listener'}</strong><small>{title}</small></div><button type="button" aria-label={fa ? 'بستن' : 'Close'} onClick={() => setOpen(false)}><X size={18}/></button></header>
        {!user ? <p className="listener-muted">{fa ? 'برای ارسال محتوا وارد حساب کاربری شوید.' : 'Sign in to share this content in a message.'}</p> : <>
          <label className="share-message-search"><Search size={16}/><input value={query} onChange={(e) => void search(e.target.value)} placeholder={fa ? 'نام یا نام کاربری را جست‌وجو کنید' : 'Search by name or username'} autoFocus /></label>
          <div className="share-message-people">{loading ? <p className="listener-muted"><LoaderCircle size={15} className="playlist-spin"/> {fa ? 'در حال جست‌وجو…' : 'Searching…'}</p> : people.map((person) => <button type="button" key={person.id} disabled={Boolean(sending)} onClick={() => void sendTo(person)}><span className="share-message-avatar">{person.displayName?.slice(0,1) || '•'}</span><span><b>{person.displayName}</b><small>{person.handle ? `@${person.handle}` : ''}</small></span>{sending === person.id ? <LoaderCircle size={16} className="playlist-spin"/> : <Send size={15}/>}</button>)}{query.trim().length >= 2 && !loading && !people.length ? <p className="listener-muted">{fa ? 'کاربری پیدا نشد.' : 'No users found.'}</p> : null}</div>
        </>}
        {notice ? <p className="listener-success" role="status"><Check size={15}/>{notice}</p> : null}
        {error ? <p className="listener-error" role="alert">{error}</p> : null}
      </section>
    </div> : null}
  </>;
}
