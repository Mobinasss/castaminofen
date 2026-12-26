import type { Metadata } from 'next';
import Link from 'next/link';
import { ProfileSocial } from '@/components/profile-social';
import { ProfileAvatarImage } from '@/components/profile-avatar-image';
import { catalogGet, type CatalogPodcast } from '@/lib/catalog';
import { extractProfileLinks } from '@/lib/profile-links';
import { formatCount } from '@/lib/format';
import { getTranslations } from 'next-intl/server';

const API = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const PUBLIC_API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

type Profile = {
  userId: string;
  displayName: string;
  handle: string;
  bio?: string | null;
  avatarKey?: string | null;
  coverKey?: string | null;
  showInterests: boolean;
  showSubscriptions: boolean;
  showPlaylists: boolean;
  visibility: 'PUBLIC' | 'PRIVATE';
  showActivity: boolean;
};
type Interest = { id: string; name: string; slug: string };
type FavoritePodcast = { id: string; title: string; slug: string; coverImageUrl?: string | null; author?: string | null; totalEpisodes: number };
type FavoriteCreator = { id: string; profile: { displayName: string; handle: string | null; avatarKey?: string | null } | null };
type PublicPlaylist = { id: string; title: string; slug: string; _count: { items: number } };
type Result = { profile: Profile; followersCount: number; followingCount: number; interests?: Interest[]; favoritePodcasts?: FavoritePodcast[]; favoriteCreators?: FavoriteCreator[]; publicPlaylists?: PublicPlaylist[] };
type ProfilePost = { id: string; body: string; createdAt: string; activityType?: string; timestampSeconds?: number | null; playlist?: {title:string;slug:string}|null; episode?: { id: string; title: string; podcast: { title: string } } | null; podcast?: { title: string; slug: string } | null };
type Creator = { podcastsCreated: { id: string; title: string; slug: string; coverImageUrl?: string | null; totalEpisodes: number }[] };

async function load(handle: string): Promise<Result | null> {
  try {
    const response = await fetch(`${API}/profiles/${encodeURIComponent(handle)}`, { cache: 'no-store' });
    return response.ok ? (await response.json()).data : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const result = await load((await params).handle);
  return result
    ? { title: `${result.profile.displayName} (@${result.profile.handle}) | Castaminofen`, description: result.profile.bio ?? 'Listener profile on Castaminofen.' }
    : { title: 'Profile not found' };
}

export default async function ProfilePage({ params }: { params: Promise<{ locale: string; handle: string }> }) {
  const t = await getTranslations('pageProfilesHandle');
  const { locale, handle } = await params;
  
  const result = await load(handle);
  if (!result) {
    return (
      <main className="listener-page">
        <h1>{t('profileNotFound')}</h1>
        <Link href={`/${locale}/explore`}>{t('explore')}</Link>
      </main>
    );
  }
  const profile = result.profile;
  const creator = await catalogGet<Creator | null>(`/catalog/creators/${encodeURIComponent(handle)}`, null);
  const ownPlaylists = result.publicPlaylists ?? [];
  let activity: ProfilePost[] = [];
  if (profile.showActivity) { try { const response = await fetch(`${PUBLIC_API}/profiles/${encodeURIComponent(profile.handle)}/posts`, { cache: 'no-store' }); if (response.ok) activity = ((await response.json()).data?.items ?? []) as ProfilePost[]; } catch { activity = []; } }
  const podcasts = (creator?.podcastsCreated ?? []) as CatalogPodcast[];
  const links = extractProfileLinks(profile.bio);

  return (
    <main className="listener-page premium-dashboard">
      <Link className="listener-back" href={`/${locale}/explore`}>← {t('explore')}</Link>
      <header className="profile-header">
        <div className="profile-cover" role="img" aria-label={t('profileCover')} style={profile.coverKey ? { backgroundImage: `linear-gradient(90deg,rgba(8,15,28,.48),rgba(8,15,28,.12)),url("${PUBLIC_API}/profiles/${encodeURIComponent(profile.handle)}/cover?v=${encodeURIComponent(profile.coverKey ?? '')}")` } : undefined} />
        <div className="profile-avatar">
          <span className="profile-avatar-fallback">{profile.displayName.slice(0, 1).toUpperCase()}</span>{profile.avatarKey ? <ProfileAvatarImage src={`${PUBLIC_API}/profiles/${encodeURIComponent(profile.handle)}/avatar?v=${encodeURIComponent(profile.avatarKey)}`} width={150} height={150} /> : null}
        </div>
        <div>
          <span className="listener-eyebrow">{t('publicProfile')}</span>
          <h1>{profile.displayName}</h1>
          <p className="listener-muted">@{profile.handle}</p>
          {profile.bio ? <p>{profile.bio}</p> : null}
          {links.length ? (
            <ul className="profile-link-list">
              {links.map((href) => (
                <li key={href}><a href={href} rel="noopener noreferrer" target="_blank">{href.replace(/^https?:\/\//, '')}</a></li>
              ))}
            </ul>
          ) : null}
          <ProfileSocial
            userId={profile.userId}
            handle={profile.handle}
            initialFollowers={result.followersCount}
            initialFollowing={result.followingCount}
            locale={locale === 'fa' ? 'fa' : 'en'}
          />
        </div>
      </header>

      <section className="listener-section">
        <h2>{t('socialActivityVisibility')}</h2>
        <p className="listener-muted">
          {profile.showActivity
            ? (t('publicActivityIsShared'))
            : (t('thisListenerHasHidden'))}
        </p>
      </section>
      <section className="listener-section">
        <h2>{t('postsAndSocialActivity')}</h2>
        {!profile.showActivity ? <p className="listener-muted">{t('thisUserHasHidden')}</p> : activity.length ? <div className="profile-activity-list">{activity.map(post => <article key={post.id}><Link href={`/${locale}/community/posts/${post.id}`}><p>{post.body}</p></Link>{post.playlist ? <Link href={`/${locale}/playlists/${post.playlist.slug}`}>{t('playlist')} {post.playlist.title}</Link> : post.episode ? <Link href={`/${locale}/episodes/${post.episode.id}`}>{t('episode')} {post.episode.title}</Link> : post.podcast ? <Link href={`/${locale}/podcasts/${post.podcast.slug}`}>{t('podcast')} {post.podcast.title}</Link> : null}<small>{new Date(post.createdAt).toLocaleDateString(locale)}</small></article>)}</div> : <p className="listener-muted">{t('noPublicSocialActivity')}</p>}
      </section>
      {profile.showInterests ? <section className="listener-section"><h2>{t('listeningInterests')}</h2>{result.interests?.length ? <div className="profile-interest-chips profile-interest-display">{result.interests.map(item=><span key={item.id}>{item.name}</span>)}</div> : <p className="listener-muted">{t('noInterestsAddedYet')}</p>}</section> : null}
      {profile.showSubscriptions ? <><section className="listener-section"><h2>{t('favoritePodcasts')}</h2><div className="simple-list">{(result.favoritePodcasts??[]).map(item=><Link key={item.id} href={`/${locale}/podcasts/${item.slug}`}><strong>{item.title}</strong><span>{item.author??''} · {formatCount(item.totalEpisodes,locale)} {t('episodes')}</span></Link>)}</div>{!result.favoritePodcasts?.length?<p className="listener-muted">{t('noPublicFavoritePodcasts')}</p>:null}</section><section className="listener-section"><h2>{t('favoriteCreators')}</h2><div className="simple-list">{(result.favoriteCreators??[]).filter(x=>x.profile?.handle).map(item=><Link key={item.id} href={`/${locale}/profiles/${item.profile!.handle}`}><strong>{item.profile!.displayName}</strong><span>@{item.profile!.handle}</span></Link>)}</div>{!result.favoriteCreators?.length?<p className="listener-muted">{t('noFollowedCreatorsTo')}</p>:null}</section></> : null}
      {profile.showPlaylists ? <section className="listener-section">
        <h2>{t('publicPlaylists')}</h2>
        <div className="simple-list">
          {ownPlaylists.map((item) => (
            <Link key={item.id} href={`/${locale}/playlists/${item.slug}`}>
              <strong>{item.title}</strong>
              <span>{formatCount(item._count.items, locale)} {t('episodes')}</span>
            </Link>
          ))}
        </div>
        {!ownPlaylists.length ? <p className="listener-muted">{t('noPublicPlaylistsAre')}</p> : null}
      </section> : null}
      <section className="listener-section">
        <h2>{t('publishedContent')}</h2>
        <div className="simple-list">
          {podcasts.map((item) => (
            <Link key={item.id} href={`/${locale}/podcasts/${item.slug}`}>
              <strong>{item.title}</strong>
              <span>{formatCount(item.totalEpisodes, locale)} {t('episodes')}</span>
            </Link>
          ))}
        </div>
        {!podcasts.length ? <p className="listener-muted">{t('thisAccountHasNo')}</p> : null}
      </section>
    </main>
  );
}
