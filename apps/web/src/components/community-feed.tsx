'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUpRight, AudioLines, Bookmark, Heart, MessageCircle, Paperclip, Repeat2, Send, ShieldAlert, Trash2, UserRound, X, Clock3 } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';
import { PodcastArtwork } from '@/components/podcast-artwork';

type Locale = 'fa' | 'en';
type SocialPost = {
  id: string; body: string; createdAt: string; timestampSeconds?: number | null; visibility: 'PUBLIC' | 'FOLLOWERS';
  author: { id: string; profile?: { displayName: string; handle?: string | null; avatarKey?: string | null } | null };
  episode?: { id: string; title: string; durationSeconds?: number | null; podcast: { id: string; title: string; slug: string; coverImageUrl?: string | null } } | null;
  podcast?: { id: string; title: string; slug: string; coverImageUrl?: string | null } | null;
  playlist?: { id: string; title: string; slug: string; _count: { items: number } } | null;
  _count: { likes: number; reposts: number; comments: number }; isLiked: boolean; isReposted: boolean; isSaved?: boolean; repostedBy?: { id: string; comment?: string | null; profile?: { displayName: string } | null }[];
};
type SocialComment = {
  id: string;
  body: string;
  author?: { id: string; profile?: { displayName?: string | null; handle?: string | null } | null } | null;
  replies?: SocialComment[];
  myReaction?: string | null;
  deletedAt?: string | null;
  reactionCounts?: Record<string, number>;
};
type FeedResponse = { items: SocialPost[]; nextCursor: string | null };
type EpisodeItem = { id: string; title: string; publishedAt?: string | null; durationSeconds?: number | null; podcast: { title: string; slug: string; coverImageUrl?: string | null } };
type RecommendedPodcast = {id:string;title:string;slug:string;author?:string|null;coverImageUrl?:string|null;totalEpisodes:number};
const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

export function CommunityFeed({ locale }: { locale: Locale }) {
  const t = useTranslations('communityFeed');
  const fa = locale === 'fa';
  const user = useAuthStore(s => s.user);
  const [body, setBody] = useState('');
  const [feedMode, setFeedMode] = useState<'following'|'discover'>('following');
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [timestamp, setTimestamp] = useState('');
  const [items, setItems] = useState<SocialPost[]>([]);
  const [newEpisodes, setNewEpisodes] = useState<EpisodeItem[]>([]);
  const [recommendedPodcasts,setRecommendedPodcasts]=useState<RecommendedPodcast[]>([]);
  const [episodeSearch, setEpisodeSearch] = useState('');
  const [episodeResults, setEpisodeResults] = useState<EpisodeItem[]>([]);
  const [selectedEpisode, setSelectedEpisode] = useState<EpisodeItem | null>(null);
  const [attachmentOpen, setAttachmentOpen] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, SocialComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const load = useCallback(async (next?: string | null, append = false) => {
    if (!user) { setLoaded(true); return; }
    if (append) setLoadingMore(true); else { setError(''); setLoaded(false); }
    try {
      const query = next ? `?cursor=${encodeURIComponent(next)}` : '';
      const result = await authenticatedRequest<FeedResponse>(`/social/posts/${feedMode === 'discover' ? 'discover' : 'feed'}${query}`);
      if (!append && feedMode === 'discover') { const suggestions=await authenticatedRequest<{items:RecommendedPodcast[]}>('/listener/recommendations').catch(()=>({items:[]}));setRecommendedPodcasts(suggestions.items??[]); }
      if (!append && feedMode === 'following') { const legacy = await authenticatedRequest<{items: EpisodeItem[]}>('/social/feed').catch(() => ({items: []})); setNewEpisodes(legacy.items.slice(0, 6)); }
      setItems(current => append ? [...current, ...result.items] : result.items);
      setCursor(result.nextCursor);
    } catch (e) { setError(e instanceof Error ? e.message : (t('couldNotLoadThe'))); }
    finally { setLoaded(true); setLoadingMore(false); }
  }, [user, fa, feedMode]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const node=loadMoreRef.current; if(!node||!cursor)return; const observer=new IntersectionObserver(entries=>{if(entries[0]?.isIntersecting&&!loadingMore)void load(cursor,true);},{rootMargin:'320px'});observer.observe(node);return()=>observer.disconnect(); },[cursor,loadingMore,load]);
  useEffect(() => { if (episodeSearch.trim().length < 2 || selectedEpisode) { setEpisodeResults([]); return; } const timer = window.setTimeout(() => { fetch(`${API}/catalog/episodes/search?q=${encodeURIComponent(episodeSearch.trim())}`).then(r => r.ok ? r.json() : null).then(x => setEpisodeResults(x?.data?.items ?? [])).catch(() => setEpisodeResults([])); }, 250); return () => window.clearTimeout(timer); }, [episodeSearch, selectedEpisode]);

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!body.trim() || publishing) return;
    if (selectedEpisode && timestamp.trim() && (!Number.isFinite(Number(timestamp)) || Number(timestamp) < 0 || (selectedEpisode.durationSeconds && Number(timestamp) > selectedEpisode.durationSeconds))) { setError(fa ? 'زمان واردشده خارج از محدوده این اپیزود است.' : 'The timestamp is outside this episode.'); return; }
    setPublishing(true); setError('');
    try {
      const post = await authenticatedRequest<SocialPost>('/social/posts', { method: 'POST', body: JSON.stringify({ body, ...(selectedEpisode ? { episodeId: selectedEpisode.id } : {}), ...(timestamp.trim() ? { timestampSeconds: Number(timestamp) } : {}) }) });
      setItems(current => [{ ...post, isLiked: false, isReposted: false, _count: post._count ?? { likes: 0, reposts: 0, comments: 0 } }, ...current]);
      setBody(''); setEpisodeSearch(''); setEpisodeResults([]); setSelectedEpisode(null); setTimestamp(''); setAttachmentOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : (t('couldNotPublishThe'))); }
    finally { setPublishing(false); }
  }

  async function toggle(post: SocialPost, action: 'like' | 'repost') {
    const key = `${post.id}:${action}`; setBusyAction(key);
    const active = action === 'like' ? post.isLiked : post.isReposted;
    try {
      const result = await authenticatedRequest<{ active: boolean; count: number }>(`/social/posts/${post.id}/${action}`, { method: active ? 'DELETE' : 'POST' });
      setItems(current => current.map(item => item.id !== post.id ? item : { ...item, isLiked: action === 'like' ? result.active : item.isLiked, isReposted: action === 'repost' ? result.active : item.isReposted, _count: { ...item._count, [action === 'like' ? 'likes' : 'reposts']: result.count } }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
    finally { setBusyAction(null); }
  }

  async function toggleComments(postId: string) {
    if (expanded === postId) { setExpanded(null); return; }
    setExpanded(postId);
    if (comments[postId]) return;
    try { const result = await authenticatedRequest<SocialComment[]>(`/social/posts/${postId}/comments`); setComments(current => ({ ...current, [postId]: result })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load comments'); }
  }

  async function sendComment(postId: string) {
    const text = commentDrafts[postId]?.trim(); if (!text) return;
    setBusyAction(`${postId}:comment`);
    try {
      const comment = await authenticatedRequest<SocialComment>(`/social/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify({ body: text }) });
      setComments(current => ({ ...current, [postId]: [...(current[postId] ?? []), comment] }));
      setCommentDrafts(current => ({ ...current, [postId]: '' }));
      setItems(current => current.map(item => item.id === postId ? { ...item, _count: { ...item._count, comments: item._count.comments + 1 } } : item));
    } catch (e) { setError(e instanceof Error ? e.message : 'Comment failed'); }
    finally { setBusyAction(null); }
  }

  async function reactComment(commentId:string, active:boolean) {
    try { await authenticatedRequest(`/social/post-comments/${commentId}/reaction`,{method:active?'DELETE':'POST',...(active?{}:{body:JSON.stringify({reaction:'LIKE'})})}); setComments(current=>Object.fromEntries(Object.entries(current).map(([postId,rows])=>[postId,rows.map(row=>row.id===commentId?{...row,myReaction:active?null:'LIKE'}:{...row,replies:(row.replies??[]).map((reply)=>reply.id===commentId?{...reply,myReaction:active?null:'LIKE'}:reply)} )]))); }
    catch(e){setError(e instanceof Error?e.message:'Reaction failed');}
  }
  async function editComment(comment: SocialComment) { const next=window.prompt(t('editComment'),comment.body);if(next===null||!next.trim())return;try{const updated=await authenticatedRequest<SocialComment>(`/social/post-comments/${comment.id}`,{method:'PATCH',body:JSON.stringify({body:next.trim()})});setComments(current=>Object.fromEntries(Object.entries(current).map(([id,rows])=>[id,rows.map(row=>row.id===comment.id?{...row,...updated}: {...row,replies:(row.replies??[]).map((reply)=>reply.id===comment.id?{...reply,...updated}:reply)})])));}catch(e){setError(e instanceof Error?e.message:'Edit failed');}}
  async function deleteComment(comment: SocialComment) { if(!window.confirm(t('deleteThisComment')))return;try{await authenticatedRequest(`/social/post-comments/${comment.id}`,{method:'DELETE'});setComments(current=>Object.fromEntries(Object.entries(current).map(([id,rows])=>[id,rows.map(row=>row.id===comment.id?{...row,body:t('deleted'),deletedAt:new Date().toISOString()}: {...row,replies:(row.replies??[]).map((reply)=>reply.id===comment.id?{...reply,body:t('deleted'),deletedAt:new Date().toISOString()}:reply)})])));}catch(e){setError(e instanceof Error?e.message:'Delete failed');}}
  async function reportComment(commentId:string) { const reason=window.prompt(t('whyAreYouReporting'));if(!reason?.trim())return;try{await authenticatedRequest('/social/reports',{method:'POST',body:JSON.stringify({targetType:'POST_COMMENT',targetId:commentId,reason:reason.trim().slice(0,80)})});}catch(e){setError(e instanceof Error?e.message:'Report failed');}}
  async function sendReply(postId: string, parentId: string) {
    const text = replyDrafts[parentId]?.trim(); if (!text) return;
    setBusyAction(`${parentId}:reply`);
    try {
      const reply = await authenticatedRequest<SocialComment>(`/social/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify({ body: text, parentId }) });
      setComments(current => ({ ...current, [postId]: (current[postId] ?? []).map(root => root.id === parentId ? { ...root, replies: [...(root.replies ?? []), reply] } : root) }));
      setItems(current => current.map(item => item.id === postId ? { ...item, _count: { ...item._count, comments: item._count.comments + 1 } } : item));
      setReplyDrafts(current => ({ ...current, [parentId]: '' })); setReplyingTo(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Reply failed'); }
    finally { setBusyAction(null); }
  }

  async function toggleSave(post: SocialPost) {
    try { await authenticatedRequest(`/social/posts/${post.id}/save`, { method: post.isSaved ? 'DELETE' : 'POST' }); setItems(current=>current.map(item=>item.id===post.id?{...item,isSaved:!post.isSaved}:item)); }
    catch(e){setError(e instanceof Error?e.message:'Save failed');}
  }
  async function repostWithComment(post: SocialPost) {
    const comment=post.isReposted?'':window.prompt(t('addANoteTo'));
    if(comment===null)return;
    try { await authenticatedRequest(`/social/posts/${post.id}/repost`,{method:post.isReposted?'DELETE':'POST',...(post.isReposted?{}:{body:JSON.stringify({comment:comment.trim().slice(0,500)})})}); await load(); }
    catch(e){setError(e instanceof Error?e.message:'Repost failed');}
  }
  async function editPost(post: SocialPost) {
    const next=window.prompt(t('editPost'),post.body);if(next===null||!next.trim())return;
    try {const updated=await authenticatedRequest<SocialPost>(`/social/posts/${post.id}`,{method:'PATCH',body:JSON.stringify({body:next.trim()})});setItems(current=>current.map(item=>item.id===post.id?{...item,...updated}:item));}
    catch(e){setError(e instanceof Error?e.message:'Edit failed');}
  }
  async function removePost(postId: string) {
    if (!window.confirm(t('deleteThisPost'))) return;
    try { await authenticatedRequest(`/social/posts/${postId}`, { method: 'DELETE' }); setItems(current => current.filter(item => item.id !== postId)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Delete failed'); }
  }

  async function report(postId: string) {
    const reason = window.prompt(t('whyAreYouReporting2'));
    if (!reason?.trim()) return;
    try { await authenticatedRequest('/social/reports', { method: 'POST', body: JSON.stringify({ targetType: 'POST', targetId: postId, reason: reason.trim().slice(0, 80) }) }); window.alert(t('reportSubmitted')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Report failed'); }
  }

  return <main className="listener-page community-page">
    <header className="listener-header community-page-header"><div><span className="listener-eyebrow">{t('castaminofenCommunity')}</span><h1>{t('conversationsLedByAudio')}</h1><p>{t('connectYourIdeasTo')}</p><Link className="listener-secondary-action" href={`/${locale}/community/saved`}><Bookmark size={15}/>{t('savedPosts')}</Link></div><AudioLines size={34}/></header>
    {!user ? <section className="community-signin"><UserRound size={28}/><h2>{t('signInToJoin')}</h2><p>{t('yourPersonalizedFeedAnd')}</p><Link className="listener-action" href={`/${locale}/login`}>{t('signIn')}</Link></section> : <>
      <form className="social-composer social-composer--twitter" onSubmit={publish}>
        <div className="social-composer-top">
          <span className="social-avatar">{user.profile?.displayName?.slice(0,1) ?? 'U'}{user.profile?.handle&&user.profile?.avatarKey?<img src={`${API}/profiles/${encodeURIComponent(user.profile.handle)}/avatar?v=${encodeURIComponent(user.profile.avatarKey)}`} alt="" loading="lazy"/>:null}</span>
          <label htmlFor="social-post-body">{t('whatIsOnYour')}</label>
        </div>
        <textarea id="social-post-body" value={body} onChange={e=>setBody(e.target.value)} maxLength={2000} placeholder={t('shareAThoughtA')} required/>
        {selectedEpisode ? <div className="social-composer-selected-episode"><span className="social-composer-selected-art"><PodcastArtwork src={selectedEpisode.podcast.coverImageUrl} source="episode" fallback={<AudioLines size={18}/>} /></span><span><strong>{selectedEpisode.title}</strong><small>{selectedEpisode.podcast.title}</small></span><button type="button" aria-label={t('removeAttachment')} title={t('removeAttachment')} onClick={()=>{setSelectedEpisode(null);setTimestamp('');}}><X size={16}/></button></div> : null}
        {attachmentOpen && !selectedEpisode ? <div className="social-composer-attachment-panel"><div className="social-episode-picker"><input autoFocus aria-label={t('searchEpisodes')} value={episodeSearch} onChange={e=>setEpisodeSearch(e.target.value)} placeholder={t('attachAnEpisodeOptional')}/>{episodeResults.length>0&&<div className="social-episode-results">{episodeResults.map(item=><button type="button" key={item.id} onClick={()=>{setSelectedEpisode(item);setEpisodeSearch('');setEpisodeResults([]);}}><strong>{item.title}</strong><small>{item.podcast.title}</small></button>)}</div>}</div></div> : null}
        {selectedEpisode && attachmentOpen ? <div className="social-composer-timestamp"><Clock3 size={15}/><label htmlFor="social-episode-timestamp">{t('episodeTimestampInSeconds')}</label><input id="social-episode-timestamp" type="number" min="0" max={selectedEpisode.durationSeconds ?? undefined} value={timestamp} onChange={e=>setTimestamp(e.target.value)} placeholder={t('timestampSeconds')}/><small>{fa?'زمان اختیاری برای ارجاع دقیق به لحظه‌ای از اپیزود':'Optional timestamp to point to a moment in the episode.'}</small></div> : null}
        <div className="social-composer-toolbar">
          <div className="social-composer-tools"><button type="button" className={attachmentOpen||selectedEpisode?'is-active':''} aria-label={t('attachAnEpisodeOptional')} aria-expanded={attachmentOpen} title={t('attachAnEpisodeOptional')} onClick={()=>setAttachmentOpen(value=>!value)}><Paperclip size={17}/></button><span>{body.length}/2000</span><small>{t('useHandleToMention')}</small></div>
          <button className="social-composer-publish" type="submit" disabled={publishing||!body.trim()}><Send size={15}/>{publishing?(t('publishing')):(t('publish'))}</button>
        </div>
      </form>
      {error && <div className="community-feed-error" role="alert">{error}<button onClick={()=>setError('')}>{t('dismiss')}</button></div>}
      {feedMode==='following'&&newEpisodes.length>0&&<section className="community-new-episodes"><div className="community-subheading"><span className="listener-eyebrow">{t('fromCreatorsYouFollow')}</span><h2>{t('newEpisodes')}</h2></div><div className="community-episode-strip">{newEpisodes.map(item=><Link key={item.id} href={`/${locale}/episodes/${item.id}`}><span><AudioLines size={18}/></span><div><strong>{item.title}</strong><small>{item.podcast.title}</small></div><ArrowUpRight size={15}/></Link>)}</div></section>}
      {feedMode==='discover'&&recommendedPodcasts.length>0&&<section className="community-new-episodes"><div className="community-subheading"><span className="listener-eyebrow">{t('basedOnYourInterests')}</span><h2>{t('podcastsToDiscover')}</h2></div><div className="community-podcast-carousel">{recommendedPodcasts.slice(0,8).map(item=><Link className="community-podcast-slide" key={item.id} href={`/${locale}/podcasts/${item.slug}`}><span className="community-podcast-art"><PodcastArtwork src={item.coverImageUrl} source="podcast" loading="lazy" fallback={<AudioLines size={25}/>} /></span><strong>{item.title}</strong><small>{item.author??(t('podcast'))}</small><span className="community-podcast-meta">{item.totalEpisodes} {t('episodes')} <ArrowUpRight size={13}/></span></Link>)}</div></section>}
      <nav className="social-feed-tabs" aria-label={t('feedType')}><button type="button" className={feedMode==='following'?'is-active':''} onClick={()=>{setItems([]);setCursor(null);setLoaded(false);setFeedMode('following');}}>{t('following')}</button><button type="button" className={feedMode==='discover'?'is-active':''} onClick={()=>{setItems([]);setCursor(null);setLoaded(false);setFeedMode('discover');}}>{t('discover')}</button></nav><section className="social-feed" aria-label={t('socialFeed')}>
        {!loaded ? <div className="dashboard-inline-loading"/> : items.length === 0 ? <div className="listener-empty"><AudioLines size={30}/><h3>{t('yourFeedIsQuiet')}</h3><p>{t('shareTheFirstThought')}</p><Link href={`/${locale}/explore`}>{t('explorePodcasts')}</Link></div> : items.map(post => <article className="social-post-card" key={post.id}>{post.repostedBy?.length ? <div className="social-repost-context"><Repeat2 size={13}/>{post.repostedBy.map((item)=><span key={item.id}>{item.profile?.displayName??(t('listener'))}{item.comment?` — ${item.comment}`:''}</span>)} {t('reposted')}</div> : null}
          <header className="social-post-author"><span className="social-avatar">{post.author.profile?.displayName?.slice(0,1) ?? 'U'}{post.author.profile?.handle&&post.author.profile?.avatarKey?<img src={`${API}/profiles/${encodeURIComponent(post.author.profile.handle)}/avatar?v=${encodeURIComponent(post.author.profile.avatarKey)}`} alt="" loading="lazy"/>:null}</span><div><Link href={post.author.profile?.handle ? `/${locale}/profiles/${post.author.profile.handle}` : `/${locale}/community/posts/${post.id}`}><strong>{post.author.profile?.displayName ?? (t('listener'))}</strong></Link><small>{post.author.profile?.handle ? `@${post.author.profile.handle} · ` : ''}{new Date(post.createdAt).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</small></div><button className="social-report" title={t('reportPost')} onClick={()=>void report(post.id)}><ShieldAlert size={16}/></button>{post.author.id===user.id&&<button className="social-report" title={t('editPost2')} onClick={()=>void editPost(post)}><span aria-hidden>✎</span></button>}{post.author.id===user.id&&<button className="social-report" title={t('deletePost')} onClick={()=>void removePost(post.id)}><Trash2 size={16}/></button>}</header>
          <Link className="social-post-body social-post-body-link" href={`/${locale}/community/posts/${post.id}`}>{post.body}</Link>
          {post.playlist&&<Link className="social-audio-attachment" href={`/${locale}/playlists/${post.playlist.slug}`}><span><AudioLines size={20}/></span><div><small>{t('sharedPlaylist')}</small><strong>{post.playlist.title}</strong><small>{post.playlist._count.items} {t('episodes')}</small></div><ArrowUpRight size={17}/></Link>}
          {(post.episode||post.podcast)&&<Link className="social-audio-attachment" href={post.episode?`/${locale}/episodes/${post.episode.id}${post.timestampSeconds!==null&&post.timestampSeconds!==undefined?`?t=${post.timestampSeconds}`:''}`:`/${locale}/podcasts/${post.podcast!.slug}`}><span><AudioLines size={20}/></span><div><small>{post.episode?(t('attachedEpisode')):(t('attachedPodcast'))}</small><strong>{post.episode?.title??post.podcast?.title}</strong><small>{post.episode?.podcast.title??post.podcast?.title}{post.timestampSeconds!==null&&post.timestampSeconds!==undefined?` · ${Math.floor(post.timestampSeconds/60)}:${String(post.timestampSeconds%60).padStart(2,'0')}`:''}</small></div><ArrowUpRight size={17}/></Link>}
          <footer className="social-post-actions"><button aria-label={t('savePost')} className={post.isSaved?'is-active':''} title={t('savePost')} onClick={()=>void toggleSave(post)}><Bookmark size={16}/></button><button aria-label={t('like')} title={t('like')} className={post.isLiked?'is-active':''} disabled={busyAction===`${post.id}:like`} onClick={()=>void toggle(post,'like')}><Heart size={17}/><span>{post._count.likes}</span></button><button aria-label={t('comments')} title={t('comments')} className={expanded===post.id?'is-active':''} onClick={()=>void toggleComments(post.id)}><MessageCircle size={17}/><span>{post._count.comments}</span></button><button aria-label={t('repost')} title={t('repost')} className={post.isReposted?'is-active':''} disabled={busyAction===`${post.id}:repost`} onClick={()=>void repostWithComment(post)}><Repeat2 size={17}/><span>{post._count.reposts}</span></button></footer>
          {expanded===post.id&&<div className="social-comments"><div className="social-comment-list">{(comments[post.id]??[]).map(comment=><div className="social-comment-thread" key={comment.id}><div className="social-comment">{comment.author?.profile?.handle?<Link href={`/${locale}/profiles/${comment.author.profile.handle}`}><strong>{comment.author.profile.displayName??(t('listener'))}</strong></Link>:<strong>{comment.author?.profile?.displayName??(t('listener'))}</strong>}<p>{comment.body}</p><button className={comment.myReaction?'is-active':'social-reply-trigger'} onClick={()=>void reactComment(comment.id,Boolean(comment.myReaction))}><Heart size={13}/></button>{comment.author?.id===user.id&&<><button className="social-reply-trigger" onClick={()=>void editComment(comment)}>{t('edit')}</button><button className="social-reply-trigger" onClick={()=>void deleteComment(comment)}>{t('delete')}</button></>}<button className="social-reply-trigger" onClick={()=>void reportComment(comment.id)}>{t('report')}</button><button className="social-reply-trigger" onClick={()=>setReplyingTo(replyingTo===comment.id?null:comment.id)}>{t('reply')}</button></div>{(comment.replies??[]).map((reply)=><div className="social-comment social-comment-reply" key={reply.id}>{reply.author?.profile?.handle?<Link href={`/${locale}/profiles/${reply.author.profile.handle}`}><strong>{reply.author.profile.displayName??(t('listener'))}</strong></Link>:<strong>{reply.author?.profile?.displayName??(t('listener'))}</strong>}<p>{reply.body}</p><button className={reply.myReaction?'is-active':'social-reply-trigger'} onClick={()=>void reactComment(reply.id,Boolean(reply.myReaction))}><Heart size={13}/></button>{reply.author?.id===user.id&&<><button className="social-reply-trigger" onClick={()=>void editComment(reply)}>{t('edit')}</button><button className="social-reply-trigger" onClick={()=>void deleteComment(reply)}>{t('delete')}</button></>}<button className="social-reply-trigger" onClick={()=>void reportComment(reply.id)}>{t('report')}</button></div>)}{replyingTo===comment.id&&<div className="social-comment-compose social-reply-compose"><input value={replyDrafts[comment.id]??''} onChange={e=>setReplyDrafts(current=>({...current,[comment.id]:e.target.value}))} maxLength={1200} placeholder={t('writeAReply')}/><button disabled={!replyDrafts[comment.id]?.trim()||busyAction===`${comment.id}:reply`} onClick={()=>void sendReply(post.id,comment.id)}><Send size={14}/></button></div>}</div>)}</div><div className="social-comment-compose"><input value={commentDrafts[post.id]??''} onChange={e=>setCommentDrafts(current=>({...current,[post.id]:e.target.value}))} maxLength={1200} placeholder={t('writeAComment')}/><button disabled={!commentDrafts[post.id]?.trim()||busyAction===`${post.id}:comment`} onClick={()=>void sendComment(post.id)}><Send size={15}/></button></div></div>}
        </article>)}
      </section>
      {cursor&&<div ref={loadMoreRef} aria-hidden="true" style={{height:1}}/>}{cursor&&<button className="social-load-more" disabled={loadingMore} onClick={()=>void load(cursor,true)}>{loadingMore?(t('loading')):(t('loadMorePosts'))}</button>}
    </>}
  </main>;
}
