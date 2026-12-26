'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Globe2, Headphones, Lock, Plus, Users } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';

type Category = { id: string; name: string; slug: string };
type Group = {
  id: string;
  category?: Category | null;
  name: string;
  slug: string;
  description?: string | null;
  coverImageUrl?: string | null;
  visibility: 'PUBLIC' | 'PRIVATE';
  isMember?: boolean;
  myRole?: string | null;
  podcast?: { title: string } | null;
  _count?: { members: number; posts: number };
};

export function GroupHub({ locale }: { locale: 'fa' | 'en' }) {
  const t = useTranslations('groupHub');
  const user = useAuthStore((state) => state.user);
  const router = useRouter();
  const [items, setItems] = useState<Group[]>([]);
  const [mine, setMine] = useState<Group[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [podcastId, setPodcastId] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [newGroupCategoryId, setNewGroupCategoryId] = useState('');

  const refresh = async (filter = selectedCategoryId) => {
    const [discover, joined, topics] = await Promise.all([
      authenticatedRequest<{ items: Group[] }>(`/groups${filter ? `?categoryId=${encodeURIComponent(filter)}` : ''}`),
      authenticatedRequest<Group[]>('/groups/mine'),
      authenticatedRequest<Category[]>('/social/discover/categories')
    ]);
    setItems(discover.items);
    setMine(joined);
    setCategories(topics);
  };

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('invite');
    if (!user) {
      if (token) setInviteToken(token);
      return;
    }
    const activeToken = token || inviteToken;
    if (activeToken) {
      authenticatedRequest<{ groupId: string }>('/groups/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token: activeToken })
      }).then((result) => router.push(`/${locale}/groups/${result.groupId}`))
        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Invalid invitation'));
      return;
    }
    const initialCategory = new URLSearchParams(window.location.search).get('categoryId') ?? '';
    setSelectedCategoryId(initialCategory);
    void refresh(initialCategory).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load groups'));
  }, [user?.id, locale, inviteToken]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    setError('');
    try {
      const group = await authenticatedRequest<Group>('/groups', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          rules,
          visibility,
          ...(podcastId.trim() ? { podcastId: podcastId.trim() } : {}),
          ...(newGroupCategoryId ? { categoryId: newGroupCategoryId } : {})
        })
      });
      setName('');
      setDescription('');
      setRules('');
      setPodcastId('');
      setNewGroupCategoryId('');
      await refresh();
      window.location.assign(`/${locale}/groups/${group.id}`);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to create group');
    } finally {
      setBusy(false);
    }
  }

  async function join(id: string) {
    setBusy(true);
    try {
      await authenticatedRequest(`/groups/${id}/join`, { method: 'POST' });
      await refresh();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : t('unableToJoin'));
    } finally {
      setBusy(false);
    }
  }

  return <main className="listener-page community-page">
    <header className="listener-header"><div><span className="listener-eyebrow">CASTAMINOFEN / LISTENER GROUPS</span><h1>{t('listenerCommunities')}</h1><p>{t('smallCommunitiesAroundPodcasts')}</p></div><Users size={32}/></header>
    {error && <p className="listener-error" role="alert">{error}</p>}
    {!user && <section className="community-signin"><h2>{t('signInToDiscover')}</h2><Link className="listener-action" href={`/${locale}/login${inviteToken ? `#invite=${encodeURIComponent(inviteToken)}` : ''}`}>{t('signIn')}</Link></section>}
    {user && <section className="community-create">
      <h2>{t('createAGroup')}</h2>
      <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} placeholder={t('groupName')}/>
      <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} placeholder={t('shortDescription')}/>
      <textarea value={rules} onChange={(event) => setRules(event.target.value)} maxLength={5000} placeholder={t('groupRulesOptional')}/>
      <input value={podcastId} onChange={(event) => setPodcastId(event.target.value)} placeholder={t('relatedPodcastIDOptional')}/>
      <select value={newGroupCategoryId} onChange={(event) => setNewGroupCategoryId(event.target.value)}><option value="">{t('noCategory')}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
      <select value={visibility} onChange={(event) => setVisibility(event.target.value as 'PUBLIC' | 'PRIVATE')}><option value="PUBLIC">{t('public')}</option><option value="PRIVATE">{t('privateInviteOnly')}</option></select>
      <button className="listener-action" disabled={busy || !name.trim()} onClick={() => void create()}><Plus size={16}/>{t('createGroup')}</button>
    </section>}
    {mine.length > 0 && <section className="community-group-section"><h2>{t('yourGroups')}</h2><div className="community-group-grid">{mine.map((group) => <GroupCard key={group.id} group={group} locale={locale}/>)}</div></section>}
    <section className="community-group-section">
      <h2>{t('discoverGroups')}</h2>
      <select aria-label={t('filterGroupsByTopic')} value={selectedCategoryId} onChange={(event) => {
        setSelectedCategoryId(event.target.value);
        void refresh(event.target.value).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to filter groups'));
      }}><option value="">{t('allTopics')}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
      <div className="community-group-grid">{items.map((group) => <article className="social-post-card community-group-card" key={group.id}>
        <GroupArtwork src={group.coverImageUrl}/>
        <div className="community-group-card-copy">
          <h3><Link href={`/${locale}/groups/${group.id}`}>{group.name}</Link></h3>
          <p>{group.description || t('listenerDiscussionGroup')}</p>
          <small>{group.visibility === 'PRIVATE' ? <Lock size={12}/> : <Globe2 size={12}/>} {group.visibility === 'PRIVATE' ? t('private') : t('public')} · {group._count?.members ?? 0} {t('members')} · {group._count?.posts ?? 0} {t('posts')}</small>
          {group.category && <small>{group.category.name}</small>}
          {group.podcast && <small><Headphones size={12}/> {group.podcast.title}</small>}
        </div>
        <div className="community-group-card-actions">{group.isMember
          ? <Link className="listener-secondary-action" href={`/${locale}/groups/${group.id}`}>{t('open')}</Link>
          : <button className="listener-action" disabled={busy || group.visibility === 'PRIVATE'} onClick={() => void join(group.id)}>{t('join')}</button>}
        </div>
      </article>)}</div>
      {!items.length && <p className="listener-muted">{t('noPublicGroupsYet')}</p>}
    </section>
  </main>;
}

function GroupArtwork({ src }: { src?: string | null | undefined }) {
  return <div className="community-group-card-icon" aria-hidden="true">
    {src ? <img src={src} alt="" loading="lazy"/> : <Users size={22}/>}
  </div>;
}

function GroupCard({ group, locale }: { group: Group; locale: 'fa' | 'en' }) {
  const t = useTranslations('groupHub');
  return <article className="social-post-card community-group-card">
    <GroupArtwork src={group.coverImageUrl}/>
    <div className="community-group-card-copy"><h3><Link href={`/${locale}/groups/${group.id}`}>{group.name}</Link></h3><p>{group.description}</p><small>{group.myRole} · {group._count?.members ?? 0} {t('members')}</small></div>
    <Link className="listener-secondary-action" href={`/${locale}/groups/${group.id}`}>{t('open2')}</Link>
  </article>;
}
