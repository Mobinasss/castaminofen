import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ProfileSocial } from '@/components/profile-social';

const API = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
type PublicProfile = { profile: { userId: string; displayName: string; handle: string | null; bio?: string | null; visibility: 'PUBLIC' | 'PRIVATE' }; followersCount: number; followingCount: number };

export default async function ProfileByIdPage({ params }: { params: Promise<{ locale: string; userId: string }> }) {
  const { locale, userId } = await params;
  const t = await getTranslations('pageProfilesHandle');
  let result: PublicProfile | null = null;
  try {
    const response = await fetch(`${API}/profiles/by-id/${encodeURIComponent(userId)}`, { cache: 'no-store' });
    if (response.ok) result = (await response.json()).data as PublicProfile;
  } catch { result = null; }
  if (!result?.profile) notFound();
  if (result.profile.handle) redirect(`/${locale}/profiles/${encodeURIComponent(result.profile.handle)}`);

  return <main className="listener-page premium-dashboard">
    <Link className="listener-back" href={`/${locale}/explore`}>← {t('explore')}</Link>
    <header className="profile-header profile-header--id-fallback">
      <div className="profile-cover" role="img" aria-label={t('profileCover')} />
      <div className="profile-avatar"><span className="profile-avatar-fallback">{result.profile.displayName.slice(0, 1).toUpperCase()}</span></div>
      <div><span className="listener-eyebrow">{t('publicProfile')}</span><h1>{result.profile.displayName}</h1>{result.profile.bio ? <p>{result.profile.bio}</p> : null}
        <ProfileSocial userId={result.profile.userId} handle={null} initialFollowers={result.followersCount} initialFollowing={result.followingCount} locale={locale === 'fa' ? 'fa' : 'en'} />
      </div>
    </header>
  </main>;
}
