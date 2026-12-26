'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { CheckCircle2, LoaderCircle, Save } from 'lucide-react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';

type Locale = 'fa' | 'en';
type ProfileData = { displayName: string; handle: string | null; bio: string | null };

export function ProfileEditor({ locale }: { locale: Locale }) {
  const t = useTranslations('profileEditor');
  
  const nameId = useId();
  const handleId = useId();
  const bioId = useId();
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authenticatedRequest<ProfileData>('/social/me/profile')
      .then((profile) => {
        if (!active) return;
        setDisplayName(profile.displayName);
        setHandle(profile.handle ?? '');
        setBio(profile.bio ?? '');
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load profile'); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const handleInvalid = handle.length > 0 && handle.length < 3;

  const nameInvalid = displayName.trim().length > 0 && displayName.trim().length < 2;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || nameInvalid || handleInvalid) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await authenticatedRequest('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName: displayName.trim(), handle: handle.trim() || null, bio: bio.trim() || null }),
      });
      if (user) setUser({ ...user, profile: { ...user.profile, displayName: displayName.trim(), locale: user.profile?.locale ?? locale, handle: handle.trim() || null, bio: bio.trim() || null, avatarKey: user.profile?.avatarKey ?? null, coverKey: user.profile?.coverKey ?? null } });
      setMessage(t('yourProfileHasBeen'));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : (t('unableToSaveProfile')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="profile-editor" onSubmit={save} noValidate>

      <label htmlFor={nameId}>{t('displayName')}
        <input id={nameId} value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={80} autoComplete="name" required disabled={!ready || busy} aria-invalid={nameInvalid} />
      </label>
      <label htmlFor={handleId}>{t('publicHandle')}
        <input id={handleId} value={handle} onChange={(event) => setHandle(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30))} minLength={3} maxLength={30} pattern="[a-z0-9_]{3,30}" placeholder="your_handle" autoComplete="username" disabled={!ready || busy} aria-invalid={handleInvalid} aria-describedby={`${handleId}-hint`} />
        <small id={`${handleId}-hint`}>{t('lowercaseLettersNumbersAnd')}</small>
      </label>
      <label htmlFor={bioId}>{t('bio')}
        <textarea id={bioId} value={bio} onChange={(event) => setBio(event.target.value)} maxLength={500} rows={4} disabled={!ready || busy} />
        <small>{bio.length}/500</small>
      </label>
      <div className="profile-editor-actions">
        <button type="submit" disabled={!ready || busy || displayName.trim().length < 2 || handleInvalid}>
          {busy ? <><LoaderCircle size={15} className="spin" /> {t('saving')}</> : <><Save size={15} /> {t('saveChanges')}</>}
        </button>
        {message ? <small className="profile-save-success" role="status"><CheckCircle2 size={14} />{message}</small> : null}
        {error ? <small className="profile-save-error" role="alert">{error}</small> : null}
      </div>
    </form>
  );
}
