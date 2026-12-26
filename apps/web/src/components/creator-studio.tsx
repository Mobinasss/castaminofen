'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { formatClock } from '@/lib/player-queue';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { StudioEpisodeDialog, type EpisodeCreate, type EpisodePatch, type StudioEpisode } from '@/components/studio-episode-dialog';
import { StudioPodcastDialog, type PodcastCreate, type PodcastPatch, type StudioPodcast } from '@/components/studio-podcast-dialog';

type Locale = 'fa' | 'en';
type Organization = { organization: { id: string; name: string; slug: string }; role: { key: string; name: string } };
type Podcast = StudioPodcast & { status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; visibility: string; totalEpisodes: number; _count: { episodes: number } };
type Episode = StudioEpisode & { status: 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED' | 'PROCESSING' | 'FAILED'; durationSeconds: number | null; scheduledAt?: string | null; isExplicit?: boolean; podcast: { title: string; slug: string } };
type Overview = { podcasts: number; publishedPodcasts: number; episodes: number; publishedEpisodes: number; draftEpisodes: number; listeningSeconds30d: number; playbackEvents30d: number; distinctListeners30d: number; topEpisodes: { id: string; title: string; podcastTitle: string; listenedSeconds: number }[]; metricsBasis: string };
type StatusFilter = 'ALL' | 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED';

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function CreatorStudio({ locale }: { locale: Locale }) {
  const t = useTranslations('creatorStudio');
  const ready = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [podcasts, setPodcasts] = useState<Podcast[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [studioLoading, setStudioLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const [episodeDialog, setEpisodeDialog] = useState<{ mode: 'create' | 'edit'; episode?: Episode } | null>(null);
  const [podcastDialog, setPodcastDialog] = useState<{ mode: 'create' | 'edit'; podcast?: Podcast } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Episode | null>(null);
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [podcastFilter, setPodcastFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [query, setQuery] = useState('');
  const [rssValidation, setRssValidation] = useState<Record<string, {valid:boolean;rssUrl:string;publishedEpisodeCount:number;errors:string[]}>>({});
  const activeOrganization = useMemo(() => organizations.find((x) => x.organization.id === organizationId), [organizations, organizationId]);
  const canManage = ['OWNER', 'ADMIN', 'EDITOR'].includes(activeOrganization?.role.key ?? '');

  const statusLabel = (status: string) => {
    const key = `status${status.charAt(0)}${status.slice(1).toLowerCase()}`;
    return t(key);
  };
  const listeningLabel = (seconds: number) => (seconds < 3600 ? t('minutesShort', { n: Math.round(seconds / 60) }) : t('hoursShort', { n: Math.round(seconds / 3600) }));

  const loadOrganizations = useCallback(async () => {
    const result = await authenticatedRequest<Organization[]>('/organizations');
    setOrganizations(result);
    setOrganizationId((current) => current || result[0]?.organization.id || '');
  }, []);

  const loadStudio = useCallback(async (id: string) => {
    if (!id) return;
    setError('');
    setStudioLoading(true);
    try {
      const [podcastResult, episodeResult, statsResult] = await Promise.allSettled([
        authenticatedRequest<Podcast[]>(`/organizations/${id}/studio/podcasts`),
        authenticatedRequest<Episode[]>(`/organizations/${id}/studio/episodes`),
        authenticatedRequest<Overview>(`/organizations/${id}/studio/overview`).catch(() => null)
      ]);
      if (podcastResult.status === 'fulfilled') setPodcasts(podcastResult.value);
      if (episodeResult.status === 'fulfilled') setEpisodes(episodeResult.value);
      if (statsResult.status === 'fulfilled') setOverview(statsResult.value);
      const failed = [podcastResult, episodeResult, statsResult].find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected') setError(errorText(failed.reason, t('unableToLoadCreator')));
    } catch (e) {
      setError(errorText(e, t('unableToLoadCreator')));
    } finally {
      setStudioLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!ready || !user) return;
    loadOrganizations().catch((e) => setError(errorText(e, t('errLoadOrganizations'))));
  }, [ready, user, loadOrganizations, t]);

  useEffect(() => { if (organizationId) void loadStudio(organizationId); }, [organizationId, loadStudio]);

  /** Runs a studio action; returns true on success. Errors go to the dialog when one is open. */
  async function run(action: () => Promise<void>, fallback: string, options: { success?: string; inDialog?: boolean } = {}) {
    setBusy(true);
    setError('');
    setDialogError('');
    setSuccess('');
    try {
      await action();
      if (options.success) setSuccess(options.success);
      return true;
    } catch (e) {
      (options.inDialog ? setDialogError : setError)(errorText(e, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createOrganization(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      await authenticatedRequest('/organizations', { method: 'POST', body: JSON.stringify({ name: orgName, slug: orgSlug }) });
      setOrgName('');
      setOrgSlug('');
      const result = await authenticatedRequest<Organization[]>('/organizations');
      setOrganizations(result);
      setOrganizationId(result[result.length - 1]?.organization.id ?? result[0]?.organization.id ?? '');
    }, t('errCreateWorkspace'));
  }

  async function createPodcast(value: PodcastCreate) {
    const ok = await run(async () => {
      await authenticatedRequest(`/organizations/${organizationId}/podcasts`, { method: 'POST', body: JSON.stringify(value) });
      await loadStudio(organizationId);
    }, t('errCreatePodcast'), { success: t('createdPodcast'), inDialog: true });
    if (ok) setPodcastDialog(null);
  }

  async function patchPodcast(id: string, value: PodcastPatch) {
    const ok = await run(async () => {
      await authenticatedRequest(`/organizations/${organizationId}/podcasts/${id}`, { method: 'PATCH', body: JSON.stringify(value) });
      await loadStudio(organizationId);
    }, t('errUpdatePodcast'), { success: t('savedPodcast'), inDialog: true });
    if (ok) setPodcastDialog(null);
  }

  async function changePodcastStatus(podcast: Podcast) {
    await run(async () => {
      const status = podcast.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
      await authenticatedRequest(`/organizations/${organizationId}/podcasts/${podcast.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await loadStudio(organizationId);
    }, t('errUpdatePodcast'));
  }

  async function validateFeed(podcastId: string) {
    await run(async () => {
      const result = await authenticatedRequest<{valid:boolean;rssUrl:string;publishedEpisodeCount:number;errors:string[]}>(`/organizations/${organizationId}/studio/podcasts/${podcastId}/rss`);
      setRssValidation((current) => ({...current,[podcastId]:result}));
    }, t('feedValidationFailed'), { success:t('feedValidationComplete') });
  }

  async function createEpisode(value: EpisodeCreate) {
    const { podcastId, ...body } = value;
    const ok = await run(async () => {
      await authenticatedRequest(`/organizations/${organizationId}/podcasts/${podcastId}/episodes`, { method: 'POST', body: JSON.stringify({ ...body, status: 'DRAFT' }) });
      await loadStudio(organizationId);
    }, t('errCreateEpisode'), { success: t('createdEpisode'), inDialog: true });
    if (ok) setEpisodeDialog(null);
  }

  async function patchEpisode(id: string, value: EpisodePatch) {
    const ok = await run(async () => {
      await authenticatedRequest(`/organizations/${organizationId}/studio/episodes/${id}`, { method: 'PATCH', body: JSON.stringify(value) });
      await loadStudio(organizationId);
    }, t('errUpdateEpisode'), { success: t('savedEpisode'), inDialog: true });
    if (ok) setEpisodeDialog(null);
  }

  async function toggleEpisodePublished(episode: Episode) {
    await run(async () => {
      await authenticatedRequest(`/organizations/${organizationId}/studio/episodes/${episode.id}`, { method: 'PATCH', body: JSON.stringify({ status: episode.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' }) });
      await loadStudio(organizationId);
    }, t('errUpdateEpisode'));
  }

  async function deleteEpisode() {
    if (!deleteTarget) return;
    const ok = await run(async () => {
      await authenticatedRequest(`/organizations/${organizationId}/studio/episodes/${deleteTarget.id}`, { method: 'DELETE' });
      await loadStudio(organizationId);
    }, t('errDeleteEpisode'), { success: t('episodeDeletedSuccessfully') });
    if (ok) setDeleteTarget(null);
  }

  const visibleEpisodes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return episodes.filter((e) =>
      (podcastFilter === 'ALL' || e.podcastId === podcastFilter) &&
      (statusFilter === 'ALL' || e.status === statusFilter) &&
      (!needle || e.title.toLowerCase().includes(needle)));
  }, [episodes, podcastFilter, statusFilter, query]);

  if (!ready) return <main className="listener-page"><p>{t('loading')}</p></main>;
  if (!user) return <main className="listener-page"><h1>{t('creatorStudio')}</h1><p>{t('signInToAccess')}</p><Link className="listener-action" href={`/${locale}/login`}>{t('signIn')}</Link></main>;

  const listLoading = studioLoading && !podcasts.length && !episodes.length;

  return (
    <main className="listener-page creator-studio">
      <header className="listener-header">
        <div><span className="listener-eyebrow">{t('creatorWorkspace')}</span><h1>{t('creatorStudio')}</h1><p>{t('manageYourContentAnd')}</p></div>
        <Link className="listener-action" href={`/${locale}/explore`}>{t('viewCatalog')}</Link>
      </header>
      {error && <p className="listener-error" role="alert">{error}</p>}
      {success && <p className="profile-save-success" role="status">{success}</p>}
      {!organizations.length ? (
        <section className="studio-panel">
          <h2>{t('createYourCreatorWorkspace')}</h2>
          <p>{t('createAnOrganizationTo')}</p>
          <form className="studio-form" onSubmit={(e) => void createOrganization(e)}>
            <label>{t('workspaceName')}<input required minLength={2} maxLength={100} value={orgName} onChange={(e) => setOrgName(e.target.value)} /></label>
            <label>{t('urlSlug')}<input dir="ltr" required pattern="[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])" value={orgSlug} onChange={(e) => setOrgSlug(e.target.value.toLowerCase())} /></label>
            <button disabled={busy}>{t('createWorkspace')}</button>
          </form>
        </section>
      ) : <>
        <div className="studio-toolbar">
          <label>{t('workspace')}
            <select value={organizationId} onChange={(e) => setOrganizationId(e.target.value)}>
              {organizations.map((x) => <option key={x.organization.id} value={x.organization.id}>{x.organization.name} · {x.role.name}</option>)}
            </select>
          </label>
        </div>
        <section className="studio-stats" aria-busy={studioLoading}>
          <div><strong>{overview?.podcasts ?? podcasts.length}</strong><span>{t('podcasts')}</span></div>
          <div><strong>{overview?.publishedEpisodes ?? episodes.filter((x) => x.status === 'PUBLISHED').length}</strong><span>{t('publishedEpisodes')}</span></div>
          <div><strong>{overview?.draftEpisodes ?? episodes.filter((x) => x.status === 'DRAFT').length}</strong><span>{t('drafts')}</span></div>
          <div><strong>{listeningLabel(overview?.listeningSeconds30d ?? 0)}</strong><span>{t('recordedListening30d')}</span></div>
        </section>

        <section className="studio-panel">
          <div className="studio-section-head">
            <div><span className="listener-eyebrow">{t('eyebrowPodcasts')}</span><h2>{t('yourPodcasts')}</h2></div>
            {canManage && <button type="button" className="ui-button ui-button--primary ui-button--md" disabled={busy} onClick={() => { setDialogError(''); setPodcastDialog({ mode: 'create' }); }}>{t('newPodcast')}</button>}
          </div>
          <div className="studio-list">
            {podcasts.map((podcast) => (
              <article key={podcast.id} className="studio-row">
                <div>
                  <strong>{podcast.title}</strong>
                  <div className="studio-meta">
                    <span className={`studio-badge is-${podcast.status.toLowerCase()}`}>{statusLabel(podcast.status)}</span>
                    <small>{t('episodeCount', { count: podcast._count.episodes })}</small>
                  </div>
                  <Link href={`/${locale}/podcasts/${podcast.slug}`}>{t('openPublicPage')}</Link>
                  <div className="studio-rss-actions">
                    <button type="button" disabled={busy} onClick={() => void validateFeed(podcast.id)}>{t('validateRSS')}</button>
                    <a href={`${(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '')}/api/v1/feeds/${podcast.slug}.xml`} target="_blank" rel="noreferrer">{t('openRSS')}</a>
                    <button type="button" onClick={() => void navigator.clipboard.writeText(`${(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '')}/api/v1/feeds/${podcast.slug}.xml`)}>{t('copyRSS')}</button>
                  </div>
                  {rssValidation[podcast.id] ? <small className={rssValidation[podcast.id]?.valid ? 'studio-field-hint' : 'studio-field-hint is-error'}>
                    {rssValidation[podcast.id]?.valid ? t('rssValid', { count:rssValidation[podcast.id]?.publishedEpisodeCount ?? 0 }) : rssValidation[podcast.id]?.errors.join(' · ')}
                  </small> : null}
                </div>
                {canManage && (
                  <div className="studio-row-actions">
                    <button type="button" disabled={busy} onClick={() => { setDialogError(''); setPodcastDialog({ mode: 'edit', podcast }); }}>{t('edit')}</button>
                    <button type="button" disabled={busy} onClick={() => void changePodcastStatus(podcast)}>{podcast.status === 'PUBLISHED' ? t('unpublish') : t('publishPodcast')}</button>
                  </div>
                )}
              </article>
            ))}
          </div>
          {listLoading ? <p className="listener-muted">{t('loading')}</p> : null}
          {!listLoading && !podcasts.length && <p className="listener-muted">{t('noPodcastsInThis')}</p>}
        </section>

        <section className="studio-panel">
          <div className="studio-section-head">
            <div><span className="listener-eyebrow">{t('eyebrowEpisodes')}</span><h2>{t('episodes2')}</h2></div>
            {canManage && <button type="button" className="ui-button ui-button--primary ui-button--md" disabled={busy || !podcasts.length} onClick={() => { setDialogError(''); setEpisodeDialog({ mode: 'create' }); }}>{t('newEpisode')}</button>}
          </div>
          <div className="studio-filters">
            <label className="studio-filter-search"><span className="sr-only">{t('searchEpisodes')}</span>
              <input type="search" value={query} placeholder={t('searchEpisodes')} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label><span className="sr-only">{t('podcast')}</span>
              <select value={podcastFilter} onChange={(e) => setPodcastFilter(e.target.value)}>
                <option value="ALL">{t('allPodcasts')}</option>
                {podcasts.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </label>
            <div className="studio-chips" role="group" aria-label={t('filterStatus')}>
              {(['ALL', 'DRAFT', 'PUBLISHED', 'SCHEDULED', 'ARCHIVED'] as const).map((s) => (
                <button key={s} type="button" className={statusFilter === s ? 'is-on' : ''} aria-pressed={statusFilter === s} onClick={() => setStatusFilter(s)}>
                  {s === 'ALL' ? t('filterAll') : statusLabel(s)}
                </button>
              ))}
            </div>
          </div>
          <div className="studio-list">
            {visibleEpisodes.map((episode) => (
              <article key={episode.id} className="studio-row">
                <div>
                  <strong>{episode.title}</strong>
                  <small>{episode.podcast.title}{episode.durationSeconds ? ` · ${formatClock(episode.durationSeconds)}` : ''}</small>
                  <div className="studio-meta">
                    <span className={`studio-badge is-${episode.status.toLowerCase()}`}>{statusLabel(episode.status)}</span>
                    <span className={`studio-badge ${episode.audioUrl ? 'is-ok' : 'is-warn'}`}>{episode.audioUrl ? t('audioLinked') : t('noAudio')}</span>
                  </div>
                  {canManage && episode.status !== 'PUBLISHED' && !episode.audioUrl ? <small className="studio-field-hint">{t('publishNeedsAudio')}</small> : null}
                </div>
                {canManage && (
                  <div className="studio-row-actions">
                    <button type="button" disabled={busy} onClick={() => { setDialogError(''); setEpisodeDialog({ mode: 'edit', episode }); }}>{t('edit')}</button>
                    <button type="button" disabled={busy || (episode.status !== 'PUBLISHED' && !episode.audioUrl)} onClick={() => void toggleEpisodePublished(episode)}>{episode.status === 'PUBLISHED' ? t('unpublish2') : t('publish')}</button>
                    <button className="studio-danger" type="button" disabled={busy} onClick={() => { setSuccess(''); setDeleteTarget(episode); }}>{t('delete')}</button>
                  </div>
                )}
              </article>
            ))}
          </div>
          {listLoading ? <p className="listener-muted">{t('loading')}</p> : null}
          {!listLoading && !episodes.length && <p className="listener-muted">{t('noEpisodesHaveBeen')}</p>}
          {!listLoading && episodes.length > 0 && !visibleEpisodes.length && <p className="listener-muted">{t('noMatch')}</p>}
        </section>

        <section className="studio-panel">
          <div className="studio-section-head"><div><span className="listener-eyebrow">{t('eyebrowAudience')}</span><h2>{t('audienceInsights')}</h2></div></div>
          <p className="listener-muted">{t('metricsBelowAreCalculated')}</p>
          <div className="studio-stats compact">
            <div><strong>{overview?.distinctListeners30d ?? 0}</strong><span>{t('distinctListenerAccounts')}</span></div>
            <div><strong>{overview?.playbackEvents30d ?? 0}</strong><span>{t('playbackCheckpoints')}</span></div>
          </div>
          <div className="studio-list">
            {overview?.topEpisodes.map((x) => (
              <article className="studio-row" key={x.id}><div><strong>{x.title}</strong><small>{x.podcastTitle}</small></div><span>{t('minutesShort', { n: Math.round(x.listenedSeconds / 60) })}</span></article>
            ))}
          </div>
          {!overview?.topEpisodes.length && <p className="listener-muted">{t('episodeRankingsWillAppear')}</p>}
        </section>
        <section className="studio-panel studio-notice"><h2>{t('uploadPublishingWorkflow')}</h2><p>{t('contentManagementAndImmediate')}</p></section>
      </>}
      <section className="studio-panel studio-profile-panel">
        <div className="studio-section-head"><div><span className="listener-eyebrow">{t('eyebrowIdentity')}</span><h2>{t('creatorIdentity')}</h2></div></div>
        <p className="listener-muted">{t('yourCreatorIdentityReuses')}</p>
        <Link className="listener-action" href={`/${locale}/dashboard?tab=account`}>{t('editAccountIdentity')}</Link>
      </section>

      <StudioPodcastDialog
        open={!!podcastDialog} mode={podcastDialog?.mode ?? 'create'} locale={locale} organizationId={organizationId} podcast={podcastDialog?.podcast ?? null}
        busy={busy} error={dialogError} onClose={() => setPodcastDialog(null)} onCreate={createPodcast} onPatch={patchPodcast}
      />
      <StudioEpisodeDialog
        open={!!episodeDialog} mode={episodeDialog?.mode ?? 'create'} organizationId={organizationId} podcasts={podcasts}
        defaultPodcastId={podcastFilter !== 'ALL' ? podcastFilter : (podcasts[0]?.id ?? '')} episode={episodeDialog?.episode ?? null}
        busy={busy} error={dialogError} onClose={() => setEpisodeDialog(null)} onCreate={createEpisode} onPatch={patchEpisode}
      />
      <ConfirmDialog open={!!deleteTarget} title={t('deleteEpisode')} description={t('permanentlyDelete', { v0: deleteTarget?.title ?? '' })} confirmLabel={t('deletePermanently')} cancelLabel={t('cancel')} busy={busy} onClose={() => { if (!busy) setDeleteTarget(null); }} onConfirm={() => void deleteEpisode()} />
    </main>
  );
}
