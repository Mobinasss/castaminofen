'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Heart, LoaderCircle, MessageCircle } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { ReportButton } from '@/components/community-safety';
import { formatClock } from '@/lib/player-queue';
import { usePlayerStore } from '@/lib/player-store';
import { useLocale, useTranslations } from 'next-intl';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

type Person = { id: string; profile?: { displayName: string; handle?: string | null; avatarKey?: string | null } | null };
type Comment = {
  id: string;
  body: string;
  timestampSeconds: number;
  createdAt: string;
  anchorCurrent: boolean;
  likedByMe?: boolean;
  author: Person;
  _count: { likes: number; replies: number };
  replies: { id: string; body: string; author: Person }[];
};
type Discussion = {
  id: string;
  title: string;
  body: string;
  startSeconds: number;
  endSeconds: number | null;
  createdAt: string;
  anchorCurrent: boolean;
  author: Person;
  _count: { replies: number };
  replies: { id: string; body: string; author: Person }[];
};

function usePlayhead(episodeId: string) {
  return usePlayerStore((s) => (s.track?.id === episodeId ? s.currentTime : 0));
}
function PlayheadClock({ episodeId }: { episodeId: string }) {
  return <>{formatClock(usePlayhead(episodeId))}</>;
}
function PlayheadFill({ episodeId, duration }: { episodeId: string; duration: number }) {
  const playhead = usePlayhead(episodeId);
  return <i className="player-progress-fill" style={{ width: `${duration > 0 ? Math.min(100, (playhead / duration) * 100) : 0}%` }} />;
}

// Signed-in listeners need an authenticated read so `likedByMe` is correct; fall back to the public read.
async function loadSocial<T>(path: string): Promise<T> {
  if (useAuthStore.getState().accessToken) {
    try { return await authenticatedRequest<T>(path); } catch { /* fall through to the public endpoint */ }
  }
  const response = await fetch(`${API}${path}`);
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()).data as T;
}

function Avatar({ person }: { person: Person }) {
  const t = useTranslations('episodeCommunity');
  const handle = person.profile?.handle;
  const name = person.profile?.displayName ?? (t('listener'));
  const [failed, setFailed] = useState(false);
  if (handle && !failed) {
    return <img className="sc-avatar" src={`${API}/profiles/${handle}/avatar`} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  }
  return <span className="sc-avatar" aria-hidden="true">{name.slice(0, 1)}</span>;
}

function CommentComposer({
  episodeId,
  user,
  busy,
  value,
  onChange,
  onSubmit,
  disabledHint,
  autoFocus = false
}: {
  episodeId: string;
  user: boolean;
  busy: boolean;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  disabledHint: string;
  autoFocus?: boolean;
}) {
  const t = useTranslations('episodeCommunity');
  const locale = useLocale();
  return (
    <form className="sc-composer" onSubmit={onSubmit}>
      <textarea
        value={value}
        maxLength={2000}
        disabled={!user || busy}
        placeholder={t('whatDoYouThink')}
        aria-label={t('whatDoYouThink')}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
      />
      <div className="sc-composer-row">
        <button type="submit" className="listener-action" disabled={!user || busy || !value.trim()}>
          {busy ? <LoaderCircle size={14} className="player-spin" /> : null}
          {!user ? t('signInToComment') : <>{t('commentAt')} <PlayheadClock episodeId={episodeId} /></>}
        </button>
        {!user ? <small className="listener-muted"><Link href={`/${locale}/login`}>{disabledHint}</Link></small> : null}
      </div>
    </form>
  );
}

export function EpisodeCommunity({
  episodeId,
  locale,
  durationSeconds,
  podcastAuthor
}: {
  episodeId: string;
  locale: 'fa' | 'en';
  durationSeconds?: number | null | undefined;
  podcastAuthor?: string | null | undefined;
}) {
  const t = useTranslations('episodeCommunity');
  const user = useAuthStore((s) => s.user);
  const playerDuration = usePlayerStore((s) => (s.track?.id === episodeId ? s.duration : 0));
  const commentsOpen = usePlayerStore((s) => s.commentsOpen);
  const [comments, setComments] = useState<Comment[]>([]);
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [end, setEnd] = useState('');
  const [replyTarget, setReplyTarget] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [editingComment, setEditingComment] = useState('');
  const [editBody, setEditBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<'time' | 'new'>('time');
  const [activeTab, setActiveTab] = useState<'comments' | 'discussions'>('comments');
  const [likes, setLikes] = useState<Record<string, { liked: boolean; count: number }>>({});
  const [kb, setKb] = useState(0);

  const getPlayhead = () => {
    const state = usePlayerStore.getState();
    return state.track?.id === episodeId ? state.currentTime : 0;
  };

  const refresh = useCallback(async (before?: string) => {
    const query = before ? `?before=${encodeURIComponent(before)}` : '';
    const [c, d] = await Promise.all([
      loadSocial<{ items?: Comment[]; nextCursor?: string | null }>(`/social/episodes/${episodeId}/comments${query}`),
      before ? Promise.resolve(null) : loadSocial<Discussion[]>(`/social/episodes/${episodeId}/discussions`)
    ]);
    const items = c?.items ?? [];
    setComments((prev) => {
      const merged = before ? [...prev, ...items.filter((item) => !prev.some((p) => p.id === item.id))] : items;
      return merged;
    });
    setNextCursor(c?.nextCursor ? String(c.nextCursor) : null);
    if (d) setDiscussions(d ?? []);
    if (!before) {
      setLikes(Object.fromEntries(items.map((item) => [item.id, { liked: Boolean(item.likedByMe), count: item._count.likes }])));
    }
  }, [episodeId]);

  useEffect(() => {
    setLoading(true);
    void refresh()
      .catch(() => setError(t('couldNotLoadCommunity')))
      .finally(() => setLoading(false));
  }, [refresh, user?.id]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  const ordered = useMemo(() => {
    const copy = [...comments];
    if (sort === 'new') copy.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    else copy.sort((a, b) => a.timestampSeconds - b.timestampSeconds || +new Date(a.createdAt) - +new Date(b.createdAt));
    return copy;
  }, [comments, sort]);

  async function submitComment(e: FormEvent) {
    e.preventDefault();
    if (!user || !comment.trim()) return;
    setBusy(true);
    setError('');
    try {
      await authenticatedRequest(`/social/episodes/${episodeId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ timestampSeconds: Math.floor(getPlayhead()), body: comment.trim() })
      });
      setComment('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('requestFailed'));
    } finally {
      setBusy(false);
    }
  }
  async function saveEdit(e: FormEvent, id: string) {
    e.preventDefault();
    if (!editBody.trim()) return;
    setBusy(true);
    try {
      await authenticatedRequest(`/social/comments/${id}`, { method: 'PATCH', body: JSON.stringify({ body: editBody.trim() }) });
      setEditingComment('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('requestFailed'));
    } finally {
      setBusy(false);
    }
  }
  async function deleteComment(id: string) {
    if (!window.confirm(t('confirmDelete'))) return;
    setBusy(true);
    try {
      await authenticatedRequest(`/social/comments/${id}`, { method: 'DELETE' });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('requestFailed'));
    } finally {
      setBusy(false);
    }
  }
  async function submitReply(e: FormEvent, kind: 'comment' | 'discussion', id: string) {
    e.preventDefault();
    if (!user || !replyBody.trim()) return;
    setBusy(true);
    try {
      if (kind === 'comment') {
        await authenticatedRequest(`/social/episodes/${episodeId}/comments`, {
          method: 'POST',
          body: JSON.stringify({ timestampSeconds: Math.floor(getPlayhead()), body: replyBody.trim(), parentId: id })
        });
      } else {
        await authenticatedRequest(`/social/discussions/${id}/replies`, { method: 'POST', body: JSON.stringify({ body: replyBody.trim() }) });
      }
      setReplyBody('');
      setReplyTarget('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('requestFailed'));
    } finally {
      setBusy(false);
    }
  }
  async function submitDiscussion(e: FormEvent) {
    e.preventDefault();
    if (!user || !title.trim() || !topic.trim()) return;
    if (end.trim() && Number(end) <= Math.floor(getPlayhead())) { setError(t('endAfterStart')); return; }
    setBusy(true);
    setError('');
    try {
      await authenticatedRequest(`/social/episodes/${episodeId}/discussions`, {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), body: topic.trim(), startSeconds: Math.floor(getPlayhead()), ...(end.trim() ? { endSeconds: Number(end) } : {}) })
      });
      setTitle('');
      setTopic('');
      setEnd('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('requestFailed'));
    } finally {
      setBusy(false);
    }
  }
  async function toggleLike(id: string) {
    if (!user) return;
    const current = likes[id] ?? { liked: false, count: comments.find((c) => c.id === id)?._count.likes ?? 0 };
    setLikes((prev) => ({ ...prev, [id]: { liked: !current.liked, count: current.count + (current.liked ? -1 : 1) } }));
    try {
      await authenticatedRequest(`/social/comments/${id}/like`, { method: current.liked ? 'DELETE' : 'POST' });
    } catch {
      setLikes((prev) => ({ ...prev, [id]: current }));
    }
  }

  function seekTo(seconds: number, allowed: boolean) {
    if (!allowed) return;
    usePlayerStore.getState().seek(seconds);
    window.dispatchEvent(new CustomEvent('castaminofen:seek', { detail: seconds }));
  }

  const duration = playerDuration || durationSeconds || 0;

  const list = (
    <div className="community-list sc-comments">
      {loading ? <p className="listener-muted">{t('loadingComments')}</p> : null}
      {!loading && !ordered.length ? <p className="listener-muted">{t('noCommentsYetStart')}</p> : null}
      {ordered.map((c) => {
        const like = likes[c.id] ?? { liked: Boolean(c.likedByMe), count: c._count.likes };
        const creator = Boolean(podcastAuthor && (c.author.profile?.displayName === podcastAuthor));
        return (
          <article className="sc-comment" key={c.id}>
            <Avatar person={c.author} />
            <div>
              <div className="sc-comment-head">
                <button
                  className="timestamp-link"
                  disabled={!c.anchorCurrent}
                  title={!c.anchorCurrent ? (t('audioSourceHasChanged')) : undefined}
                  onClick={() => seekTo(c.timestampSeconds, c.anchorCurrent)}
                >
                  {formatClock(c.timestampSeconds)}
                </button>
                <strong>{c.author.profile?.handle?<Link href={`/${locale}/profiles/${c.author.profile.handle}`}>{c.author.profile.displayName}</Link>:(c.author.profile?.displayName ?? (t('listener2')))}</strong>
                {creator ? <span className="sc-badge">{t('creator')}</span> : null}
              </div>
              <p>{c.body}</p>
              <small>
                <button type="button" className={`sc-like${like.liked ? ' is-on' : ''}`} disabled={!user} onClick={() => void toggleLike(c.id)} aria-pressed={like.liked}>
                  <Heart size={12} fill={like.liked ? 'currentColor' : 'none'} /> {like.count}
                </button>
                {' · '}
                {c._count.replies} {t('replies')}
              </small>
              {user?.id === c.author.id ? (
                <>
                  <button type="button" className="community-reply-trigger" onClick={() => { setEditingComment(c.id); setEditBody(c.body); }}>{t('edit')}</button>
                  <button type="button" className="community-reply-trigger" disabled={busy} onClick={() => void deleteComment(c.id)}>{t('delete')}</button>
                </>
              ) : null}
              {editingComment === c.id ? (
                <form className="community-inline-reply" onSubmit={(e) => void saveEdit(e, c.id)}>
                  <input aria-label={t('edit')} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                  <button disabled={busy || !editBody.trim()}>{t('save')}</button>
                </form>
              ) : null}
              {user ? (
                <>
                  <ReportButton targetType="COMMENT" targetId={c.id} locale={locale} />
                  <button type="button" className="community-reply-trigger" onClick={() => setReplyTarget(replyTarget === `c:${c.id}` ? '' : `c:${c.id}`)}>{t('reply')}</button>
                </>
              ) : null}
              {c.replies?.map((r) => (
                <p className="community-nested-reply" key={r.id}>
                  <strong>{r.author.profile?.handle?<Link href={`/${locale}/profiles/${r.author.profile.handle}`}>{r.author.profile.displayName}</Link>:(r.author.profile?.displayName ?? t('listener'))}:</strong> {r.body}
                </p>
              ))}
              {replyTarget === `c:${c.id}` ? (
                <form className="community-inline-reply" onSubmit={(e) => void submitReply(e, 'comment', c.id)}>
                  <input aria-label={t('yourReply')} value={replyBody} onChange={(e) => setReplyBody(e.target.value)} placeholder={t('yourReply')} />
                  <button disabled={busy || !replyBody.trim()}>{t('send')}</button>
                </form>
              ) : null}
            </div>
          </article>
        );
      })}
      {nextCursor ? (
        <button className="listener-secondary-action" disabled={loadingMore} onClick={() => { setLoadingMore(true); void refresh(nextCursor).finally(() => setLoadingMore(false)); }}>
          {loadingMore ? (t('loading')) : (t('loadMoreComments'))}
        </button>
      ) : null}
    </div>
  );

  const composer = (
    <CommentComposer
      episodeId={episodeId}
      user={Boolean(user)}
      busy={busy}
      value={comment}
      onChange={setComment}
      onSubmit={submitComment}
      disabledHint={t('signInToPost')}
      autoFocus={commentsOpen}
    />
  );

  return (
    <section className="episode-community">
      <header className="community-heading">
        <div>
          <span className="listener-eyebrow">{t('listenerCommunity')}</span>
          <h2>{t('commentsDiscussions')}</h2>
          <p>{t('commentsAreAnchoredTo')}</p>
        </div>
        <span className="community-playhead"><PlayheadClock episodeId={episodeId} /></span>
      </header>
      {error ? <p className="listener-error" role="alert">{error}</p> : null}
      <div className="player-progress" style={{ marginBottom: 16 }}>
        <span className="player-time"><PlayheadClock episodeId={episodeId} /></span>
        <div className="player-progress-track" aria-hidden="true">
          <PlayheadFill episodeId={episodeId} duration={duration} />
          {comments.filter((c) => c.anchorCurrent).map((c) => (
            <button
              key={c.id}
              type="button"
              className="player-progress-marker"
              style={{ insetInlineStart: `${duration > 0 ? (c.timestampSeconds / Math.max(duration, 1)) * 100 : 0}%` }}
              aria-label={formatClock(c.timestampSeconds)}
              onClick={() => seekTo(c.timestampSeconds, true)}
            />
          ))}
        </div>
        <span className="player-time">{formatClock(duration)}</span>
      </div>
      <button type="button" className="listener-action community-mobile-launch" onClick={() => usePlayerStore.getState().setCommentsOpen(true)}>
        <MessageCircle size={16} /> {t('openComments')}
      </button>
      <div className="episode-community-tabs" role="tablist" aria-label={t('listenerCommunity')}>
        <button
          id="episode-community-comments-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'comments'}
          aria-controls="episode-community-comments-panel"
          tabIndex={activeTab === 'comments' ? 0 : -1}
          className={`episode-community-tab${activeTab === 'comments' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('comments')}
          onKeyDown={(event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setActiveTab('discussions'); document.getElementById('episode-community-discussions-tab')?.focus(); } }}
        >
          <MessageCircle size={16} />
          <span>{t('comments')}</span>
          <span className="episode-community-tab-count">{comments.length}</span>
        </button>
        <button
          id="episode-community-discussions-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'discussions'}
          aria-controls="episode-community-discussions-panel"
          tabIndex={activeTab === 'discussions' ? 0 : -1}
          className={`episode-community-tab${activeTab === 'discussions' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('discussions')}
          onKeyDown={(event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setActiveTab('comments'); document.getElementById('episode-community-comments-tab')?.focus(); } }}
        >
          <MessageCircle size={16} />
          <span>{t('episodeDiscussions')}</span>
          <span className="episode-community-tab-count">{discussions.length}</span>
        </button>
      </div>
      {activeTab === 'comments' ? (
        <div id="episode-community-comments-panel" className="community-panel episode-community-tab-panel" role="tabpanel" aria-labelledby="episode-community-comments-tab">
          <h3>{t('timestampedComments')}</h3>
          <p className="community-hint">{t('yourCommentIsAnchored')}</p>
          <div className="sc-sort" role="group" aria-label={t('sortComments')}>
            <button type="button" className={`player-chip${sort === 'time' ? ' is-on' : ''}`} onClick={() => setSort('time')}>{t('byTime')}</button>
            <button type="button" className={`player-chip${sort === 'new' ? ' is-on' : ''}`} onClick={() => setSort('new')}>{t('newest')}</button>
          </div>
          {composer}
          {list}
        </div>
      ) : (
        <div id="episode-community-discussions-panel" className="community-panel episode-community-tab-panel" role="tabpanel" aria-labelledby="episode-community-discussions-tab">
          <h3>{t('episodeDiscussions')}</h3>
          <p className="community-hint">{t('openADedicatedThread')}</p>
          <form className="community-form" onSubmit={submitDiscussion}>
            <input aria-label={t('discussionTitle')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={t('discussionTitle')} disabled={!user || busy} />
            <textarea aria-label={t('whatWouldYouLike')} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={3000} placeholder={t('whatWouldYouLike')} disabled={!user || busy} />
            <label>
              {t('rangeEndSecondsOptional')}
              <input type="number" min={0} value={end} onChange={(e) => setEnd(e.target.value)} placeholder={t('optional')} disabled={!user || busy} />
            </label>
            <button disabled={!user || busy || !title.trim() || !topic.trim()}>{t('startDiscussionAt')} <PlayheadClock episodeId={episodeId} /></button>
          </form>
          <div className="community-list">
            {discussions.map((d) => (
              <article className="community-discussion" key={d.id}>
                <button
                  className="timestamp-link"
                  disabled={!d.anchorCurrent}
                  title={!d.anchorCurrent ? (t('audioSourceHasChanged')) : undefined}
                  onClick={() => seekTo(d.startSeconds, d.anchorCurrent)}
                >
                  {formatClock(d.startSeconds)}{d.endSeconds !== null ? `–${formatClock(d.endSeconds)}` : ''}
                </button>
                <strong>{d.title}</strong>
                <p>{d.body}</p>
                <small>{d.author.profile?.handle?<Link href={`/${locale}/profiles/${d.author.profile.handle}`}>{d.author.profile.displayName}</Link>:(d.author.profile?.displayName ?? t('listener'))} · {d._count.replies} {t('replies')}</small>
                {d.replies?.map((r) => (
                  <p className="community-nested-reply" key={r.id}><strong>{r.author.profile?.handle?<Link href={`/${locale}/profiles/${r.author.profile.handle}`}>{r.author.profile.displayName}</Link>:(r.author.profile?.displayName ?? t('listener'))}:</strong> {r.body}</p>
                ))}
                {user ? (
                  <>
                    <ReportButton targetType="DISCUSSION" targetId={d.id} locale={locale} />
                    <button type="button" className="community-reply-trigger" onClick={() => setReplyTarget(replyTarget === `d:${d.id}` ? '' : `d:${d.id}`)}>{t('reply')}</button>
                  </>
                ) : null}
                {replyTarget === `d:${d.id}` ? (
                  <form className="community-inline-reply" onSubmit={(e) => void submitReply(e, 'discussion', d.id)}>
                    <input aria-label={t('yourReply')} value={replyBody} onChange={(e) => setReplyBody(e.target.value)} placeholder={t('yourReply')} />
                    <button disabled={busy || !replyBody.trim()}>{t('send')}</button>
                  </form>
                ) : null}
              </article>
            ))}
            {!discussions.length ? <p className="listener-muted">{t('noDiscussionsYet')}</p> : null}
          </div>
        </div>
      )}

      {commentsOpen ? (
        <>
          <button type="button" className="sc-sheet-backdrop" aria-label={t('closeComments')} onClick={() => usePlayerStore.getState().setCommentsOpen(false)} />
          <div className="sc-sheet" role="dialog" aria-modal="true" aria-label={t('comments')} style={{ ['--player-kb' as string]: `${kb}px` }}>
            <div className="sc-sheet-head">
              <strong>{t('timedComments')}</strong>
              <button type="button" className="player-icon-btn" onClick={() => usePlayerStore.getState().setCommentsOpen(false)}>{t('close')}</button>
            </div>
            <div className="sc-sheet-body">{list}</div>
            <div className="sc-sheet-composer">{composer}</div>
          </div>
        </>
      ) : null}
    </section>
  );
}
