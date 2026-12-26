'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Bookmark, Clock3, Compass, Headphones, History, ListMusic, Radio, Settings2, Sparkles } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { SocialNotifications } from '@/components/social-notifications';
import { ProfilePrivacySettings } from '@/components/profile-privacy-settings';
import { ProfileSocial } from '@/components/profile-social';
import { ProfileEditor } from '@/components/profile-editor';
import { ProfileInterestsEditor } from '@/components/profile-interests-editor';
import { BlockedUsersManager } from '@/components/blocked-users-manager';
import { SecuritySettings } from '@/components/security-settings';
import { formatDate, formatDuration } from '@/lib/format';
import { useTranslations } from 'next-intl';

type EpisodeRef = { id: string; title: string; podcast: { title: string; slug?: string }; durationSeconds?: number | null; imageUrl?: string | null };
type Data = {
  continueListening: { id: string; positionSeconds: number; episode: EpisodeRef }[];
  recentlyPlayed: { id: string; startedAt?: string; episode: EpisodeRef }[];
  favorites: { episode: EpisodeRef }[];
  subscriptions: { podcast: { id: string; title: string; slug: string } }[];
  playlists: { id: string; title: string; slug: string; _count: { items: number } }[];
  statistics: { listeningSeconds: number; listeningEvents: number };
};
type Locale = 'fa' | 'en';
type Panel = 'listen' | 'library' | 'account';

export function ListenerDashboard({ locale }: { locale: Locale }) {
  const t = useTranslations('listenerDashboard');
  const fa = locale === 'fa';
  const ready = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<Panel>('listen');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested === 'account' || requested === 'library' || requested === 'listen') setPanel(requested);
  }, []);
  const avatarUrl = user?.profile?.handle && user.profile.avatarKey
    ? `${(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '')}/profiles/${encodeURIComponent(user.profile.handle)}/avatar?v=${encodeURIComponent(user.profile.avatarKey)}`
    : null;

  useEffect(() => {
    if (!ready) return;
    if (!user) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    authenticatedRequest<Data>('/listener/dashboard')
      .then((result) => { if (active) setData(result); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load dashboard'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [ready, user?.id]);

  const hours = Math.floor((data?.statistics.listeningSeconds ?? 0) / 3600);
  const minutes = Math.floor(((data?.statistics.listeningSeconds ?? 0) % 3600) / 60);
  const stats = useMemo(() => [
    { label: t('listeningTime'), value: `${hours}h ${minutes}m`, icon: Clock3, note: t('recordedTime') },
    { label: t('listeningSessions'), value: (data?.statistics.listeningEvents ?? 0).toLocaleString(fa ? 'fa-IR' : 'en-US'), icon: Headphones, note: t('aggregatedWithinA30Minute') },
    { label: t('savedEpisodes'), value: (data?.favorites.length ?? 0).toLocaleString(fa ? 'fa-IR' : 'en-US'), icon: Bookmark, note: t('yourCollection') },
    { label: t('subscriptions'), value: (data?.subscriptions.length ?? 0).toLocaleString(fa ? 'fa-IR' : 'en-US'), icon: Radio, note: t('podcastsYouFollow') },
  ], [data, fa, hours, minutes]);

  if (!ready || loading) return <main className="listener-page premium-dashboard"><div className="dashboard-skeleton" aria-label={t('loadingDashboard')}><div /><div /><div /><div /></div></main>;
  if (!user) return <main className="listener-page premium-dashboard"><section className="dashboard-hero"><span className="listener-eyebrow">CASTAMINOFEN / YOUR SPACE</span><h1>{t('yourListeningSpace')}</h1><p>{t('signInToAccess')}</p><Link className="listener-action" href={`/${locale}/login`}>{t('signIn')} <ArrowUpRight size={16} /></Link></section></main>;

  return (
    <main className="listener-page premium-dashboard">
      <header className="dashboard-hero">
        <div className="dashboard-hero-copy">
          <span className="listener-eyebrow"><Sparkles size={13} /> {t('yourPersonalSpace')}</span>
          <h1>{t('welcomeBack', { name: user.profile?.displayName ?? t('listenerFallback') })}</h1>
          <p>{t('pickUpWhereYou')}</p>
          <div className="dashboard-hero-actions">
            <Link className="listener-action" href={`/${locale}/explore`}>{t('explorePodcasts')} <Compass size={16} /></Link>
            <Link className="dashboard-quiet-link" href={`/${locale}/library`}>{t('openLibrary')} <ArrowUpRight size={15} /></Link>
          </div>
        </div>
        <div className="dashboard-hero-art" aria-hidden="true">
          <div className="dashboard-orbit orbit-a" /><div className="dashboard-orbit orbit-b" />
          <div className="dashboard-disc">
            {avatarUrl ? <img src={avatarUrl} alt="" /> : <Headphones size={42} />}
          </div>
          <span className="dashboard-art-caption">LISTEN<br />CLOSER</span>
        </div>
      </header>

      {error ? <div className="dashboard-alert" role="alert">{error}<button type="button" onClick={() => window.location.reload()}>{t('retry')}</button></div> : null}

      <nav className="dashboard-subnav" aria-label={t('dashboardSections')}>
        {([['listen', t('listening'), Headphones], ['library', t('library'), ListMusic], ['account', t('account'), Settings2]] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" className={panel === key ? 'active' : ''} aria-current={panel === key ? 'page' : undefined} onClick={() => setPanel(key)}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </nav>

      {panel === 'listen' ? (
        <>
          <section className="dashboard-stat-grid" aria-label={t('listeningOverview')}>
            {stats.map(({ label, value, icon: Icon, note }) => (
              <article className="dashboard-stat-card" key={label}>
                <span className="dashboard-stat-icon"><Icon size={18} /></span>
                <span className="dashboard-stat-label">{label}</span>
                <strong>{value}</strong>
                <small>{note}</small>
              </article>
            ))}
          </section>
          <div className="dashboard-content-grid">
            <section className="dashboard-panel dashboard-panel-featured">
              <div className="dashboard-section-heading">
                <div><span className="listener-eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2>{t('continueListening')}</h2></div>
                <Link href={`/${locale}/library`}>{t('viewAll')} <ArrowUpRight size={14} /></Link>
              </div>
              {data?.continueListening.length ? (
                <div className="dashboard-list">
                  {data.continueListening.slice(0, 5).map((item) => {
                    const duration = item.episode.durationSeconds ?? 0;
                    const percent = duration > 0 ? Math.min(100, Math.round((item.positionSeconds / duration) * 100)) : 0;
                    return (
                      <Link className="dashboard-list-item" key={item.id} href={`/${locale}/episodes/${item.episode.id}`}>
                        <span className="dashboard-list-art"><Headphones size={19} /></span>
                        <span className="dashboard-list-copy">
                          <strong>{item.episode.title}</strong>
                          <small>{item.episode.podcast.title}</small>
                          <span className="dashboard-progress" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span>
                        </span>
                        <span className="dashboard-list-meta">{formatDuration(item.positionSeconds, locale)}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="dashboard-empty"><span><Headphones size={22} /></span><div><strong>{t('yourListeningJourneyStarts')}</strong><p>{t('startAnEpisodeAnd')}</p><Link href={`/${locale}/explore`}>{t('findAPodcast')} <ArrowUpRight size={14} /></Link></div></div>
              )}
            </section>
            <section className="dashboard-panel">
              <div className="dashboard-section-heading"><div><span className="listener-eyebrow">RECENTLY PLAYED</span><h2>{t('recentlyPlayed')}</h2></div><History size={17} /></div>
              {data?.recentlyPlayed.length ? (
                <div className="dashboard-list">
                  {data.recentlyPlayed.slice(0, 6).map((item) => (
                    <Link className="dashboard-list-item" key={item.id} href={`/${locale}/episodes/${item.episode.id}`}>
                      <span className="dashboard-list-art"><Clock3 size={18} /></span>
                      <span className="dashboard-list-copy"><strong>{item.episode.title}</strong><small>{item.episode.podcast.title}{item.startedAt ? ` · ${formatDate(item.startedAt, locale)}` : ''}</small></span>
                      <ArrowUpRight size={15} />
                    </Link>
                  ))}
                </div>
              ) : <p className="dashboard-muted">{t('playbackHistoryAppearsAfter')}</p>}
            </section>
            <section className="dashboard-panel">
              <div className="dashboard-section-heading"><div><span className="listener-eyebrow">CURATED FOR YOU</span><h2>{t('recommendedForYou')}</h2></div><Sparkles size={17} /></div>
              <RecommendationList locale={locale} />
            </section>
            <section className="dashboard-panel">
              <div className="dashboard-section-heading"><div><span className="listener-eyebrow">FROM YOUR COMMUNITY</span><h2>{t('fromYourCommunity')}</h2></div></div>
              <SocialFeed locale={locale} />
            </section>
          </div>
        </>
      ) : null}

      {panel === 'library' ? (
        <div className="dashboard-content-grid">
          <section className="dashboard-panel">
            <div className="dashboard-section-heading"><div><span className="listener-eyebrow">YOUR COLLECTION</span><h2>{t('savedEpisodes2')}</h2></div><Link href={`/${locale}/library`}>{t('library')} <ArrowUpRight size={14} /></Link></div>
            {data?.favorites.length ? data.favorites.slice(0, 8).map((item) => (
              <Link className="dashboard-list-item" key={item.episode.id} href={`/${locale}/episodes/${item.episode.id}`}>
                <span className="dashboard-list-art saved"><Bookmark size={18} /></span>
                <span className="dashboard-list-copy"><strong>{item.episode.title}</strong><small>{item.episode.podcast.title}</small></span>
                <ArrowUpRight size={15} />
              </Link>
            )) : <p className="dashboard-muted">{t('saveEpisodesYouLove')}</p>}
          </section>
          <section className="dashboard-panel">
            <div className="dashboard-section-heading"><div><span className="listener-eyebrow">YOUR PODCASTS</span><h2>{t('followedPodcasts')}</h2></div></div>
            {data?.subscriptions.length ? (
              <div className="dashboard-chip-list">
                {data.subscriptions.map((item) => (
                  <Link key={item.podcast.id} href={`/${locale}/podcasts/${item.podcast.slug}`}><span>{item.podcast.title.slice(0, 1)}</span>{item.podcast.title}<ArrowUpRight size={13} /></Link>
                ))}
              </div>
            ) : <p className="dashboard-muted">{t('followPodcastsToKeep')}</p>}
          </section>
          <section className="dashboard-panel">
            <div className="dashboard-section-heading"><div><span className="listener-eyebrow">YOUR PLAYLISTS</span><h2>{t('playlists')}</h2></div><ListMusic size={17} /></div>
            {data?.playlists.length ? data.playlists.map((item) => (
              <Link className="dashboard-list-item" key={item.id} href={`/${locale}/library/playlists/${item.id}`}>
                <span className="dashboard-list-art playlist"><ListMusic size={18} /></span>
                <span className="dashboard-list-copy"><strong>{item.title}</strong><small>{item._count.items} {t('episodes')}</small></span>
                <ArrowUpRight size={15} />
              </Link>
            )) : <p className="dashboard-muted">{t('createPlaylistsForEvery')}</p>}
          </section>
          <section className="dashboard-panel">
            <div className="dashboard-section-heading"><div><span className="listener-eyebrow">HISTORY</span><h2>{t('listeningHistory')}</h2></div></div>
            {data?.recentlyPlayed.length ? data.recentlyPlayed.map((item) => (
              <Link className="dashboard-list-item" key={`h-${item.id}`} href={`/${locale}/episodes/${item.episode.id}`}>
                <span className="dashboard-list-art"><History size={18} /></span>
                <span className="dashboard-list-copy"><strong>{item.episode.title}</strong><small>{item.episode.podcast.title}</small></span>
              </Link>
            )) : <p className="dashboard-muted">{t('fullHistoryIsAlso')}</p>}
          </section>
        </div>
      ) : null}

      {panel === 'account' ? (
        <>
          <section className="dashboard-panel dashboard-profile-panel">
            <div className="dashboard-section-heading">
              <div><span className="listener-eyebrow">ACCOUNT & IDENTITY</span><h2>{t('profileAccount')}</h2></div>
              {user.profile?.handle ? <Link href={`/${locale}/profiles/${user.profile.handle}`}>{t('viewPublicProfile')} <ArrowUpRight size={14} /></Link> : null}
            </div>
            <details className="account-accordion" open><summary>{t('profileIdentityImages')}</summary><div className="account-accordion__body"><ProfileSocial userId={user.id} handle={user.profile?.handle ?? ''} initialFollowers={0} initialFollowing={0} locale={locale} showOwnerMediaControls /><ProfileEditor locale={locale} /></div></details>
            <details className="account-accordion"><summary>{t('interestsTopics')}</summary><div className="account-accordion__body"><ProfileInterestsEditor locale={locale} /></div></details>
            <details className="account-accordion"><summary>{t('blockedUsers')}</summary><div className="account-accordion__body"><BlockedUsersManager locale={locale} /></div></details>
            <details className="account-accordion"><summary>{t('privacyControls')}</summary><div className="account-accordion__body"><p>{t('chooseWhatOthersCan')}</p><ProfilePrivacySettings locale={locale} /></div></details>
          </section>
          <details className="account-accordion" open><summary>{t('passwordSecurity')}</summary><div className="account-accordion__body"><SecuritySettings locale={locale} /></div></details>
          <details className="account-accordion"><summary>{t('notificationPreferences')}</summary><div className="account-accordion__body"><SocialNotifications locale={locale} /></div></details>
        </>
      ) : null}
    </main>
  );
}

function RecommendationList({ locale }: { locale: Locale }) {
  const t = useTranslations('listenerDashboard');
  
  const [items, setItems] = useState<{ id: string; title: string; slug: string; author?: string | null }[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    authenticatedRequest<{ items: typeof items }>('/listener/recommendations').then((x) => { if (active) setItems(x.items); }).catch(() => { if (active) setItems([]); }).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);
  if (!loaded) return <div className="dashboard-inline-loading" />;
  return items.length ? (
    <div className="dashboard-list">{items.slice(0, 5).map((item) => <Link className="dashboard-list-item" key={item.id} href={`/${locale}/podcasts/${item.slug}`}><span className="dashboard-list-art recommended"><Sparkles size={18} /></span><span className="dashboard-list-copy"><strong>{item.title}</strong><small>{item.author}</small></span><ArrowUpRight size={15} /></Link>)}</div>
  ) : <p className="dashboard-muted">{t('recommendationsBecomeMoreRelevan')}</p>;
}

function SocialFeed({ locale }: { locale: Locale }) {
  const t = useTranslations('listenerDashboard');
  
  const [items, setItems] = useState<{ id: string; title: string; publishedAt?: string | null; podcast: { title: string; slug: string } }[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    authenticatedRequest<{ items: typeof items }>('/social/feed').then((x) => { if (active) setItems(x.items); }).catch(() => { if (active) setItems([]); }).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);
  if (!loaded) return <div className="dashboard-inline-loading" />;
  return items.length ? (
    <div className="dashboard-list">{items.slice(0, 5).map((item) => <Link className="dashboard-list-item" key={item.id} href={`/${locale}/episodes/${item.id}`}><span className="dashboard-list-art community"><Radio size={18} /></span><span className="dashboard-list-copy"><strong>{item.title}</strong><small>{item.podcast.title}{item.publishedAt ? ` · ${formatDate(item.publishedAt, locale)}` : ''}</small></span><ArrowUpRight size={15} /></Link>)}</div>
  ) : <p className="dashboard-muted">{t('followCreatorsToSee')}</p>;
}
