'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedRequest } from '@/lib/auth-api';
import { Pagination } from '@castaminofen/ui';

type Locale = 'fa' | 'en';
type Tab = 'overview' | 'sources' | 'candidates' | 'review' | 'duplicates' | 'runs' | 'analytics' | 'feeds';
type Candidate = {
  id: string; title: string; author?: string | null; feedUrl?: string | null; canonicalFeedUrl?: string | null;
  podcastId?: string | null; imageUrl?: string | null;
  languageScore?: number | null; languageClassification?: string | null; lastError?: string | null; status: string;
  lastDiscoveredAt: string; source?: { key: string; name: string };
};
type Overview = {
  totalDiscovered: number; confirmedPersian: number; importedPodcasts: number; pendingReviews: number;
  rejectedCandidates: number; duplicateCandidates: number; failedFeeds: number; enabledSources: number;
  recentRuns: Array<{ id: string; status: string; candidatesFound: number; candidatesApproved: number; createdAt: string }>;
};
type Source = {
  id: string; key: string; name: string; providerType: string; enabled: boolean; lastRunAt?: string | null;
  lastSuccessAt?: string | null; lastError?: string | null;
  configuration: Record<string, unknown>;
  _count: { candidates: number; sourceRuns: number };
  episodeStorage?: EpisodeStorage;
};
type EpisodeStorage = {
  episodeCount: number; exactSizeEpisodeCount: number; durationEstimatedEpisodeCount: number;
  unestimatedEpisodeCount: number; downloadSizeBytes: string;
};
type SourcePerformance = { key: string; name: string; _count: { candidates: number; sourceRuns: number }; episodeStorage: EpisodeStorage };
type MergeTarget = { id: string; title: string; slug: string; author: string | null };
type ActiveRun = { id: string; sourceId: string; sourceName: string; status: string; candidatesFound: number; progress: number; errorMessage?: string | null };

export function estimateDiscoveryProgress(status: string, candidatesFound: number, source: Source): number {
  if (status === 'SUCCEEDED' || status === 'FAILED' || status === 'CANCELLED') return 100;
  if (status === 'QUEUED') return 0;
  const config = source.configuration;
  const numberSetting = (key: string, fallback: number, minimum: number, maximum: number) => {
    const value = Number(config[key]);
    return Number.isFinite(value) ? Math.min(maximum, Math.max(minimum, Math.floor(value))) : fallback;
  };
  const configuredTerms = Array.isArray(config.terms)
    ? config.terms.filter((term): term is string => typeof term === 'string' && term.trim().length > 0).length
    : 0;
  const catalogCrawler = source.providerType === 'SHENOTO' || source.providerType === 'DOTCAST';
  const searchTemplate = config.searchUrlTemplate;
  const terms = configuredTerms || (catalogCrawler && !searchTemplate ? 1 : 3);
  const expectedCandidates = numberSetting('limit', 50, 1, 200) *
    numberSetting('maxPages', 3, 1, 10) * terms;
  return Math.min(95, Math.max(5, Math.round(5 + (Math.max(0, candidatesFound) / expectedCandidates) * 90)));
}

export function formatApproxBytes(bytes: string, locale: Locale): string {
  const parsed = Number(bytes);
  if (!Number.isFinite(parsed) || parsed < 0) return '—';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let value = parsed;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', { maximumFractionDigits: 1 }).format(value)} ${units[unitIndex]}`;
}

export function buildDiscoveryQuery({
  page,
  pageSize,
  q,
  status,
  classification
}: {
  page: number;
  pageSize: number;
  q: string;
  status: string;
  classification: string;
}) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  if (classification) params.set('classification', classification);
  return params.toString();
}

export function PersianPodcastDiscoveryCenter({ locale }: { locale: Locale }) {
  const fa = locale === 'fa';
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [sourcePerformance, setSourcePerformance] = useState<SourcePerformance[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [runs, setRuns] = useState<Array<Record<string, unknown>>>([]);
  const [analytics, setAnalytics] = useState<Record<string, unknown>[]>([]);
  const [feeds, setFeeds] = useState<Array<Record<string, unknown>>>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pageInfo, setPageInfo] = useState({ page: 1, pageSize: 25, total: 0 });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [classification, setClassification] = useState('');
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [manualUrl, setManualUrl] = useState('');
  const [sourceHistory, setSourceHistory] = useState<Array<Record<string, unknown>>>([]);
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null);
  const [candidateActionId, setCandidateActionId] = useState('');
  const [mergeCandidate, setMergeCandidate] = useState<Candidate | null>(null);
  const [mergeQuery, setMergeQuery] = useState('');
  const [mergeTargets, setMergeTargets] = useState<MergeTarget[]>([]);
  const [selectedMergeTarget, setSelectedMergeTarget] = useState<MergeTarget | null>(null);
  const [mergeLoading, setMergeLoading] = useState(false);
  const [mergeSubmitting, setMergeSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (tab === 'overview') {
        const [overviewResult, sourceResult] = await Promise.all([
          authenticatedRequest<Overview>('/discovery/overview'),
          authenticatedRequest<SourcePerformance[]>('/discovery/analytics/sources')
        ]);
        setOverview(overviewResult);
        setSourcePerformance(sourceResult);
      }
      if (tab === 'sources') {
        const [sourceResult, performanceResult] = await Promise.all([
          authenticatedRequest<Source[]>('/discovery/sources'),
          authenticatedRequest<SourcePerformance[]>('/discovery/analytics/sources')
        ]);
        const storageByKey = new Map(performanceResult.map((source) => [source.key, source.episodeStorage]));
        setSources(sourceResult.map((source) => {
          const episodeStorage = storageByKey.get(source.key);
          return episodeStorage ? { ...source, episodeStorage } : source;
        }));
      }
      if (tab === 'candidates' || tab === 'review' || tab === 'duplicates') {
        const path = tab === 'review' ? '/discovery/review-queue' : tab === 'duplicates' ? '/discovery/duplicates' : '/discovery/candidates';
        const params = buildDiscoveryQuery({ page, pageSize, q, status, classification });
        const result = await authenticatedRequest<{ items: Candidate[]; page: number; pageSize: number; total: number; totalPages: number }>(`${path}?${params}`);
        setCandidates(result.items); setPageInfo({ page: result.page, pageSize: result.pageSize, total: result.total });
      }
      if (tab === 'runs') setRuns(await authenticatedRequest<Array<Record<string, unknown>>>('/discovery/runs'));
      if (tab === 'analytics') {
        const [languages, sourcesResult, discovery] = await Promise.all([
          authenticatedRequest<Array<Record<string, unknown>>>('/discovery/analytics/languages'),
          authenticatedRequest<Array<Record<string, unknown>>>('/discovery/analytics/sources'),
          authenticatedRequest<Array<Record<string, unknown>>>('/discovery/analytics/discovery')
        ]);
        setAnalytics([...languages, ...sourcesResult, ...discovery]);
      }
      if (tab === 'feeds') setFeeds(await authenticatedRequest<Array<Record<string, unknown>>>('/discovery/feeds/health'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (fa ? 'بارگذاری مرکز کشف ناموفق بود.' : 'Discovery center could not be loaded.'));
    } finally { setLoading(false); }
  }, [tab, page, pageSize, q, status, classification, fa]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!activeRun?.id || (activeRun.status !== 'QUEUED' && activeRun.status !== 'RUNNING')) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const run = await authenticatedRequest<{ id: string; status: string; candidatesFound: number; errorMessage?: string | null }>(`/discovery/runs/${activeRun.id}/progress`);
        if (cancelled) return;
        const progress = estimateDiscoveryProgress(run.status, run.candidatesFound, sources.find((source) => source.id === activeRun.sourceId) ?? {
          id: activeRun.sourceId, key: '', name: activeRun.sourceName, providerType: '', enabled: true,
          configuration: {}, _count: { candidates: 0, sourceRuns: 0 }
        });
        setActiveRun((current) => current?.id === run.id
          ? {
            ...current,
            status: run.status,
            candidatesFound: run.candidatesFound,
            progress,
            ...(run.errorMessage !== undefined ? { errorMessage: run.errorMessage } : {})
          }
          : current);
        if (run.status === 'SUCCEEDED' || run.status === 'FAILED' || run.status === 'CANCELLED') {
          void load();
          return;
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : (fa ? 'وضعیت اجرا دریافت نشد.' : 'Could not refresh run status.'));
      }
      if (!cancelled) timer = setTimeout(() => void poll(), 1200);
    };
    timer = setTimeout(() => void poll(), 700);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [activeRun?.id, activeRun?.sourceId, activeRun?.sourceName, activeRun?.status, fa, load, sources]);

  useEffect(() => {
    if (!mergeCandidate || mergeQuery.trim().length < 2) {
      setMergeTargets([]);
      setMergeLoading(false);
      return;
    }
    let cancelled = false;
    setMergeLoading(true);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: mergeQuery.trim() });
        const targets = await authenticatedRequest<MergeTarget[]>(`/discovery/podcasts/search?${params}`);
        if (!cancelled) setMergeTargets(targets);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : (fa ? 'جستجوی پادکست‌ها ناموفق بود.' : 'Podcast search failed.'));
      } finally {
        if (!cancelled) setMergeLoading(false);
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [mergeCandidate, mergeQuery, fa]);

  async function action(operation: () => Promise<unknown>) {
    setError('');
    try { await operation(); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : (fa ? 'عملیات ناموفق بود.' : 'Operation failed.')); }
  }

  async function selectCandidate(id: string) {
    setSelected(await authenticatedRequest<Record<string, unknown>>(`/discovery/candidates/${id}`));
  }

  async function runSource(source: Source) {
    setError('');
    setActiveRun({ id: '', sourceId: source.id, sourceName: source.name, status: 'QUEUED', candidatesFound: 0, progress: 0 });
    try {
      const run = await authenticatedRequest<{ id: string; status: string; candidatesFound: number }>(`/discovery/sources/${source.id}/run`, { method: 'POST' });
      setActiveRun({
        id: run.id, sourceId: source.id, sourceName: source.name, status: run.status,
        candidatesFound: run.candidatesFound, progress: estimateDiscoveryProgress(run.status, run.candidatesFound, source)
      });
    } catch (cause) {
      setActiveRun(null);
      setError(cause instanceof Error ? cause.message : (fa ? 'اجرای منبع آغاز نشد.' : 'Could not start discovery.'));
    }
  }

  async function candidateAction(id: string, operation: () => Promise<unknown>) {
    setCandidateActionId(id);
    try { await action(operation); }
    finally { setCandidateActionId(''); }
  }

  const tabs: [Tab, string][] = [
    ['overview', fa ? 'نمای کلی' : 'Overview'], ['sources', fa ? 'منابع' : 'Sources'],
    ['candidates', fa ? 'کاندیداها' : 'Candidates'], ['review', fa ? 'صف بررسی' : 'Review'],
    ['duplicates', fa ? 'تکراری‌ها' : 'Duplicates'], ['runs', fa ? 'تاریخچه همگام‌سازی' : 'Sync history'],
    ['analytics', fa ? 'تحلیل زبان' : 'Language analytics'], ['feeds', fa ? 'سلامت فیدها' : 'Feed health']
  ];
  const maxCandidates = Math.max(1, ...(overview?.recentRuns.map((run) => run.candidatesFound) ?? [0]));
  const languageRows = analytics.filter((item) => typeof item.languageClassification === 'string');
  const maxLanguageCount = Math.max(1, ...languageRows.map((item) =>
    Number((item._count as { _all?: number } | undefined)?._all ?? 0)
  ));

  return <section className="admin-panel" dir={fa ? 'rtl' : 'ltr'}>
    <div className="admin-panel-title"><div><span className="admin-kicker">PERSIAN PODCAST DISCOVERY</span><h2>{fa ? 'مرکز کشف پادکست‌های فارسی' : 'Persian Podcast Discovery Center'}</h2></div></div>
    <nav className="admin-nav" aria-label={fa ? 'بخش‌های کشف' : 'Discovery sections'}>{tabs.map(([key, label]) => <button key={key} type="button" className={tab === key ? 'active' : ''} onClick={() => { setTab(key); setPage(1); setSelected(null); }}>{label}</button>)}</nav>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {loading && <p className="admin-loading">{fa ? 'در حال بارگذاری…' : 'Loading…'}</p>}

    {tab === 'overview' && overview && <><div className="admin-stats">{[
      [overview.totalDiscovered, fa ? 'کل کشف‌شده‌ها' : 'Discovered'], [overview.confirmedPersian, fa ? 'فارسی تأییدشده' : 'Confirmed Persian'],
      [overview.importedPodcasts, fa ? 'واردشده' : 'Imported'], [overview.pendingReviews, fa ? 'در انتظار بررسی' : 'Pending review'],
      [overview.failedFeeds, fa ? 'فیدهای ناموفق' : 'Failed feeds'], [overview.enabledSources, fa ? 'منابع فعال' : 'Enabled sources']
    ].map(([value, label]) => <article key={String(label)}><strong>{Number(value).toLocaleString(fa ? 'fa-IR' : 'en-US')}</strong><span>{String(label)}</span></article>)}</div>
      <section className="admin-panel">
        <h3>{fa ? 'روندهای اخیر کشف' : 'Recent discovery runs'}</h3>
        <div className="discovery-trend-chart" aria-label={fa ? 'روندهای کشف' : 'Discovery trend'}>
          {overview.recentRuns.map((run) => <div key={run.id} title={`${run.candidatesFound} candidates`}><i style={{ height: `${Math.max(8, Math.round((run.candidatesFound / maxCandidates) * 100))}%` }} /><span>{run.candidatesFound}</span></div>)}
        </div>
        {overview.recentRuns.map((run) => <div className="admin-row" key={run.id}><span><b>{run.status}</b><small>{run.createdAt} · {run.candidatesFound} {fa ? 'کاندیدا' : 'candidates'} · {run.candidatesApproved} {fa ? 'تایید' : 'approved'}</small></span></div>)}
        {!overview.recentRuns.length && <p className="admin-empty">{fa ? 'روندی ثبت نشده است.' : 'No discovery runs.'}</p>}
      </section>
      <section className="admin-panel">
        <h3>{fa ? 'عملکرد منابع' : 'Source performance'}</h3>
        <p className="admin-empty">{fa ? 'آمار فقط اپیزودهای منتشرشده و دارای فایل صوتی در پادکست‌های متصل به هر منبع را می‌شمارد. اندازهٔ فید در صورت وجود استفاده می‌شود؛ برای فایل‌های بدون اندازه، تخمین بر پایهٔ ۱۲۸ kbps است.' : 'Counts include published episodes with audio in podcasts linked to each provider. RSS-reported sizes are used when available; missing sizes are estimated from duration at 128 kbps.'}</p>
        {sourcePerformance.map((source) => <div className="admin-row" key={source.key}><span><b>{source.name}</b><small>{source._count.candidates} {fa ? 'کاندیدا' : 'candidates'} · {source._count.sourceRuns} {fa ? 'اجرای منبع' : 'source runs'}</small><small>{source.episodeStorage.episodeCount.toLocaleString(fa ? 'fa-IR' : 'en-US')} {fa ? 'اپیزود دارای فایل صوتی' : 'episodes with audio'} · ~{formatApproxBytes(source.episodeStorage.downloadSizeBytes, locale)} {fa ? 'برای دانلود' : 'download size'}</small><small>{fa ? `حجم گزارش‌شده از فید: ${source.episodeStorage.exactSizeEpisodeCount} · تخمین با مدت‌زمان و ۱۲۸ kbps: ${source.episodeStorage.durationEstimatedEpisodeCount} · بدون دادهٔ حجم: ${source.episodeStorage.unestimatedEpisodeCount}` : `RSS-reported sizes: ${source.episodeStorage.exactSizeEpisodeCount} · estimated at 128 kbps: ${source.episodeStorage.durationEstimatedEpisodeCount} · no size data: ${source.episodeStorage.unestimatedEpisodeCount}`}</small></span></div>)}
        {!sourcePerformance.length && <p className="admin-empty">{fa ? 'منبعی ثبت نشده است.' : 'No source performance data.'}</p>}
      </section>
    </>}

    {tab === 'sources' && <>
      <form className="admin-row" onSubmit={(event) => { event.preventDefault(); void action(() => authenticatedRequest('/discovery/manual', { method: 'POST', body: JSON.stringify({ feedUrl: manualUrl }) })); }}>
        <input className="admin-search" value={manualUrl} onChange={(event) => setManualUrl(event.target.value)} placeholder={fa ? 'آدرس RSS یا وب‌سایت' : 'RSS or website URL'} />
        <button type="submit">{fa ? 'کشف دستی' : 'Manual discovery'}</button>
      </form>
      <p className="admin-empty">{fa
        ? 'شنوتو و دات‌کست از صفحات عمومی کاتالوگ و کانال‌ها/پادکست‌ها کاندیدا استخراج می‌کنند. لینک RSS/Atom فقط پس از اعتبارسنجی وارد همگام‌سازی می‌شود؛ موارد بدون فید معتبر در صف بررسی دستی باقی می‌مانند. برای افزودن صفحات مشخص یا تنظیم الگوی جستجوی مستند، پیکربندی JSON منبع را ویرایش کنید.'
        : 'Shenoto and Dotcast discover candidates from public catalog and show pages. RSS/Atom links enter synchronization only after validation; listings without a valid feed remain in manual review. Configure explicit page URLs or a documented search template in the source JSON.'}</p>
      <p className="admin-empty">{fa ? 'حجم دانلود تقریبی برای اپیزودهای منتشرشده و دارای صوت محاسبه می‌شود؛ فید در صورت وجود اندازهٔ گزارش‌شده دارد و برای اپیزودهای فاقد آن، نرخ ۱۲۸ kbps فرض شده است.' : 'Download totals cover published episodes with audio. RSS-reported file sizes are used when present; otherwise duration is estimated at 128 kbps.'}</p>
      {sources.map((source) => <div className="admin-row" key={source.id}><span><b>{source.name}</b><small>{source.providerType} · {source._count.candidates} {fa ? 'کاندیدا' : 'candidates'} · {source.enabled ? (fa ? 'فعال' : 'Enabled') : (fa ? 'غیرفعال' : 'Disabled')}</small>{source.episodeStorage && <><small>{source.episodeStorage.episodeCount.toLocaleString(fa ? 'fa-IR' : 'en-US')} {fa ? 'اپیزود صوتی' : 'audio episodes'} · ~{formatApproxBytes(source.episodeStorage.downloadSizeBytes, locale)}</small><small>{fa ? `حجم گزارش‌شده: ${source.episodeStorage.exactSizeEpisodeCount} · تخمین ۱۲۸ kbps: ${source.episodeStorage.durationEstimatedEpisodeCount} · نامشخص: ${source.episodeStorage.unestimatedEpisodeCount}` : `RSS-reported: ${source.episodeStorage.exactSizeEpisodeCount} · estimated at 128 kbps: ${source.episodeStorage.durationEstimatedEpisodeCount} · unknown: ${source.episodeStorage.unestimatedEpisodeCount}`}</small></>}{source.lastError && <small>{source.lastError}</small>}</span><span className="admin-actions">
        <button type="button" disabled={activeRun?.status === 'QUEUED' || activeRun?.status === 'RUNNING'} onClick={() => void runSource(source)}>{fa ? 'اجرای اکنون' : 'Run now'}</button>
        <button type="button" onClick={() => void action(() => authenticatedRequest(`/discovery/sources/${source.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !source.enabled }) }))}>{source.enabled ? (fa ? 'غیرفعال‌سازی' : 'Disable') : (fa ? 'فعال‌سازی' : 'Enable')}</button>
        <button type="button" onClick={() => {
          const raw = window.prompt(fa ? 'تنظیمات JSON منبع' : 'Source JSON configuration', JSON.stringify(source.configuration, null, 2));
          if (!raw) return;
          try {
            const configuration = JSON.parse(raw) as unknown;
            if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) throw new Error(fa ? 'تنظیمات باید یک object JSON باشد.' : 'Configuration must be a JSON object.');
            void action(() => authenticatedRequest(`/discovery/sources/${source.id}`, { method: 'PATCH', body: JSON.stringify({ configuration }) }));
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : (fa ? 'JSON نامعتبر است.' : 'Invalid JSON.'));
          }
        }}>{fa ? 'پیکربندی' : 'Configure'}</button>
        <button type="button" onClick={async () => { setSourceHistory(await authenticatedRequest<Array<Record<string, unknown>>>(`/discovery/sources/${source.id}/history`)); }}>{fa ? 'تاریخچه' : 'History'}</button>
      </span></div>)}
      {!sources.length && !loading && <p className="admin-empty">{fa ? 'منبعی تعریف نشده است.' : 'No discovery sources.'}</p>}
      {sourceHistory.map((item, index) => <div className="admin-row" key={String(item.id ?? index)}><span><b>{String(item.status ?? '')}</b><small>{String(item.startedAt ?? '')} · {String(item.candidatesFound ?? 0)} candidates</small></span></div>)}
      {activeRun && <div className="discovery-run-progress" role="status" aria-live="polite">
        <div><b>{activeRun.sourceName}</b><span>{activeRun.status} · {activeRun.progress}%</span></div>
        <progress value={activeRun.progress} max={100} aria-label={fa ? 'پیشرفت اجرای کشف' : 'Discovery run progress'} />
        <small>{activeRun.candidatesFound} {fa ? 'کاندیدا پردازش شده' : 'candidates processed'}{activeRun.status === 'RUNNING' ? (fa ? ' · درصد تقریبی' : ' · estimated progress') : ''}</small>
        {activeRun.errorMessage && <small className="admin-error">{activeRun.errorMessage}</small>}
      </div>}
    </>}

    {(tab === 'candidates' || tab === 'review' || tab === 'duplicates') && <>
      {tab !== 'duplicates' && <div className="admin-row"><input className="admin-search" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder={fa ? 'جستجو...' : 'Search…'} />
        <select className="admin-search" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">{fa ? 'همه وضعیت‌ها' : 'All statuses'}</option><option value="REVIEW">REVIEW</option><option value="APPROVED">APPROVED</option><option value="REJECTED">REJECTED</option><option value="DUPLICATE">DUPLICATE</option></select>
        <select className="admin-search" value={classification} onChange={(event) => { setClassification(event.target.value); setPage(1); }}><option value="">{fa ? 'همه طبقه‌ها' : 'All classifications'}</option><option value="DEFINITE_PERSIAN">DEFINITE_PERSIAN</option><option value="LIKELY_PERSIAN">LIKELY_PERSIAN</option><option value="UNCERTAIN">UNCERTAIN</option></select></div>}
      {candidates.map((candidate) => <div className="admin-row" key={candidate.id}><span><b>{candidate.title}</b><small>{candidate.author ?? ''} · {candidate.source?.name ?? candidate.source?.key ?? ''} · {candidate.languageClassification ?? '—'} · {candidate.languageScore ?? '—'} · {candidate.status}</small><small>{candidate.feedUrl ?? ''}</small>{!candidate.canonicalFeedUrl && candidate.status === 'REVIEW' && <small>{fa ? 'تأیید، بررسی انسانی را ثبت می‌کند؛ واردسازی تا ثبت فید معتبر انجام نمی‌شود.' : 'Approval records the review decision; import waits for a validated RSS feed.'}</small>}{!candidate.canonicalFeedUrl && candidate.status === 'APPROVED' && <small>{fa ? 'تأیید شده؛ تا زمان اعتبارسنجی فید RSS واردسازی نمی‌شود.' : 'Approved; import remains pending until an RSS feed is validated.'}</small>}{candidate.lastError && <small>{candidate.lastError}</small>}</span><span className="admin-actions">
        <button type="button" onClick={() => void selectCandidate(candidate.id)}>{fa ? 'جزئیات' : 'Details'}</button>
        {tab === 'review' && <><button type="button" disabled={candidateActionId === candidate.id} onClick={() => void candidateAction(candidate.id, () => authenticatedRequest(`/discovery/candidates/${candidate.id}/approve`, { method: 'POST', body: '{}' }))}>{fa ? 'تایید' : 'Approve'}</button><button type="button" disabled={candidateActionId === candidate.id} onClick={() => void candidateAction(candidate.id, () => authenticatedRequest(`/discovery/candidates/${candidate.id}/reject`, { method: 'POST', body: '{}' }))}>{fa ? 'رد' : 'Reject'}</button></>}
        {tab === 'duplicates' && <><button type="button" disabled={candidateActionId === candidate.id} onClick={() => void candidateAction(candidate.id, () => authenticatedRequest(`/discovery/duplicates/${candidate.id}/resolve`, { method: 'POST', body: '{}' }))}>{fa ? 'جدا' : 'Mark separate'}</button><button type="button" disabled={!candidate.podcastId || candidateActionId === candidate.id} onClick={() => { setMergeCandidate(candidate); setMergeQuery(''); setSelectedMergeTarget(null); }}>{fa ? 'ادغام' : 'Merge'}</button></>}
      </span></div>)}
      {!candidates.length && !loading && <p className="admin-empty">{fa ? 'کاندیدایی یافت نشد.' : 'No candidates found.'}</p>}
      <div className="admin-row">
        <label>{fa ? 'تعداد در صفحه' : 'Items per page'}
          <select className="admin-search" aria-label={fa ? 'تعداد در صفحه' : 'Items per page'} value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
            <option value="25">25</option><option value="50">50</option><option value="100">100</option>
          </select>
        </label>
      </div>
      <Pagination page={pageInfo.page} pageSize={pageInfo.pageSize} total={pageInfo.total} onPage={setPage} labelPrev={fa ? 'قبلی' : 'Previous'} labelNext={fa ? 'بعدی' : 'Next'} />
    </>}

    {tab === 'runs' && runs.map((run, index) => <div className="admin-row" key={String(run.id ?? index)}><span><b>{String(run.status ?? '')}</b><small>{String(run.startedAt ?? '')} · {String(run.candidatesFound ?? 0)} {fa ? 'کاندیدا' : 'candidates'} · {String(run.candidatesApproved ?? 0)} {fa ? 'تایید' : 'approved'}</small>{Boolean(run.errorMessage) && <small>{String(run.errorMessage)}</small>}</span></div>)}
    {tab === 'analytics' && <>
      <div className="discovery-trend-chart" aria-label={fa ? 'توزیع زبان' : 'Language distribution'}>
        {languageRows.map((item) => {
          const count = Number((item._count as { _all?: number } | undefined)?._all ?? 0);
          return <div key={String(item.languageClassification)} title={`${String(item.languageClassification)}: ${count}`}><i style={{ height: `${Math.max(8, Math.round((count / maxLanguageCount) * 100))}%` }} /><span>{count}</span></div>;
        })}
      </div>
      {analytics.map((item, index) => <div className="admin-row" key={String(item.id ?? item.languageClassification ?? index)}><span><b>{String(item.languageClassification ?? item.key ?? item.status ?? '')}</b><small>{JSON.stringify(item)}</small></span></div>)}
    </>}
    {tab === 'feeds' && feeds.map((feed, index) => <div className="admin-row" key={String(feed.id ?? index)}><span><b>{String(feed.url ?? '')}</b><small>{String(feed.lastHttpStatus ?? '—')} · {String(feed.lastError ?? '')}</small></span><button type="button" onClick={() => void action(() => authenticatedRequest(`/discovery/feeds/${String(feed.id)}/sync`, { method: 'POST' }))}>{fa ? 'همگام‌سازی' : 'Sync'}</button></div>)}

    {selected && <section className="admin-panel"><h3>{fa ? 'جزئیات کاندیدا' : 'Candidate details'}</h3><pre>{JSON.stringify(selected, null, 2)}</pre></section>}
    {mergeCandidate && <div className="discovery-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMergeCandidate(null); }}>
      <section className="discovery-merge-dialog" role="dialog" aria-modal="true" aria-labelledby="discovery-merge-title">
        <h3 id="discovery-merge-title">{fa ? 'انتخاب پادکست مقصد' : 'Choose target podcast'}</h3>
        <p>{fa ? `«${mergeCandidate.title}» با پادکست انتخاب‌شده ادغام می‌شود.` : `Merge “${mergeCandidate.title}” into the selected podcast.`}</p>
        <input className="admin-search" value={mergeQuery} onChange={(event) => { setMergeQuery(event.target.value); setSelectedMergeTarget(null); }} placeholder={fa ? 'جستجو بر اساس عنوان یا سازنده' : 'Search by title or creator'} aria-label={fa ? 'جستجوی پادکست مقصد' : 'Search target podcasts'} />
        {mergeLoading && <p className="admin-loading">{fa ? 'در حال جستجو…' : 'Searching…'}</p>}
        <div className="discovery-merge-results">{mergeTargets.filter((target) => target.id !== mergeCandidate.podcastId).map((target) => <button type="button" key={target.id} className={selectedMergeTarget?.id === target.id ? 'selected' : ''} onClick={() => setSelectedMergeTarget(target)}>
          <b>{target.title}</b><small>{target.author ?? target.slug}</small>
        </button>)}</div>
        {!mergeLoading && mergeQuery.trim().length >= 2 && mergeTargets.length === 0 && <p className="admin-empty">{fa ? 'پادکستی پیدا نشد.' : 'No matching podcasts found.'}</p>}
        {selectedMergeTarget && <p className="discovery-merge-selection">{fa ? `مقصد: ${selectedMergeTarget.title} (${selectedMergeTarget.author ?? selectedMergeTarget.slug})` : `Target: ${selectedMergeTarget.title} (${selectedMergeTarget.author ?? selectedMergeTarget.slug})`}</p>}
        <div className="admin-actions">
          <button type="button" disabled={!selectedMergeTarget || mergeSubmitting} onClick={() => {
            if (!selectedMergeTarget) return;
            setMergeSubmitting(true);
            void candidateAction(mergeCandidate.id, async () => {
              await authenticatedRequest(`/discovery/duplicates/${mergeCandidate.id}/merge`, {
                method: 'POST', body: JSON.stringify({ targetPodcastId: selectedMergeTarget.id })
              });
              setMergeCandidate(null);
              setSelectedMergeTarget(null);
            }).finally(() => setMergeSubmitting(false));
          }}>{mergeSubmitting ? (fa ? 'در حال ادغام…' : 'Merging…') : (fa ? 'تأیید ادغام' : 'Confirm merge')}</button>
          <button type="button" disabled={mergeSubmitting} onClick={() => setMergeCandidate(null)}>{fa ? 'لغو' : 'Cancel'}</button>
        </div>
      </section>
    </div>}
  </section>;
}
