'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { changePassword, listSessions, logout, revokeSession, type AccountSession } from '@/lib/auth-api';
import { formatDate } from '@/lib/format';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { useTranslations } from 'next-intl';

export function SecuritySettings({ locale }: { locale: 'fa' | 'en' }) {
  const t = useTranslations('securitySettings');
  
  const currentId = useId();
  const nextId = useId();
  const confirmId = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [pending, setPending] = useState<AccountSession | null>(null);

  function loadSessions() {
    listSessions().then(setSessions).catch(() => setSessions([]));
  }

  useEffect(() => { loadSessions(); }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (newPassword.length < 12) {
      setError(t('theNewPasswordMust'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('passwordConfirmationDoesNot'));
      return;
    }
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(t('passwordUpdatedOtherSessions'));
      loadSessions();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : (t('unableToChangePassword')));
    } finally {
      setBusy(false);
    }
  }

  async function confirmRevoke() {
    if (!pending) return;
    setBusy(true);
    try {
      const result = await revokeSession(pending.id);
      if (result.currentSession) await logout();
      else loadSessions();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : (t('unableToRevokeSession')));
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <div className="security-settings">
      <form className="profile-editor" onSubmit={save} noValidate>
        <label htmlFor={currentId}>{t('currentPassword')}
          <input id={currentId} type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} disabled={busy} />
        </label>
        <label htmlFor={nextId}>{t('newPassword')}
          <input id={nextId} type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} disabled={busy} aria-invalid={newPassword.length > 0 && newPassword.length < 12} />
          <small>{t('atLeast12Characters')}</small>
        </label>
        <label htmlFor={confirmId}>{t('confirmNewPassword')}
          <input id={confirmId} type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={busy} aria-invalid={confirmPassword.length > 0 && confirmPassword !== newPassword} />
        </label>
        <div className="profile-editor-actions">
          <button type="submit" disabled={busy || !currentPassword || newPassword.length < 12}>{busy ? (t('updating')) : (t('updatePassword'))}</button>
          {success ? <small className="profile-save-success" role="status">{success}</small> : null}
          {error ? <small className="profile-save-error" role="alert">{error}</small> : null}
        </div>
      </form>
      <div className="session-list">
        <h3>{t('activeSessions')}</h3>
        {sessions.map((session) => (
          <div className="admin-row" key={session.id}>
            <span>
              <b>{session.isCurrent ? (t('thisDevice')) : (session.userAgent || (t('unknownDevice')))}</b>
              <small>{t('lastSeen')} · {formatDate(session.lastSeenAt, locale)}</small>
            </span>
            <button type="button" className="listener-secondary-action" disabled={busy} onClick={() => setPending(session)}>
              {session.isCurrent ? (t('signOutHere')) : (t('revoke'))}
            </button>
          </div>
        ))}
        {!sessions.length ? <p className="dashboard-muted">{t('noActiveSessionsWere')}</p> : null}
      </div>
      <ConfirmDialog
        open={Boolean(pending)}
        title={t('revokeSession')}
        description={t('thisDeviceWillBe')}
        confirmLabel={t('revoke')}
        cancelLabel={t('cancel')}
        busy={busy}
        onConfirm={() => void confirmRevoke()}
        onClose={() => setPending(null)}
      />
    </div>
  );
}
