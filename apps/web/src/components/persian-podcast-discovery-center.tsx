'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedRequest } from '@/lib/auth-api';
import { Pagination } from '@castaminofen/ui';

type Locale = 'fa' | 'en';
type Tab = 'overview' | 'sources' | 'candidates' | 'review' | 'duplicates' | 'runs' | 'analytics' | 'feeds';
type Candidate = {
  id: string; title: string; author?: string | null; feedUrl?: string | null; imageUrl?: string | null;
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
};
type SourcePerformance = { key: string; name: string; _count: { candidates: number; sourceRuns: number } };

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
      if (tab === 'sources') setSources(await authenticatedRequest<Source[]>('/discovery/sources'));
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

  async function action(operation: () => Promise<unknown>) {
    setError('');
    try { await operation(); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : (fa ? 'عملیات ناموفق بود.' : 'Operation failed.')); }
  }

  async function selectCandidate(id: string) {
    setSelected(await authenticatedRequest<Record<string, unknown>>(`/discovery/candidates/${id}`));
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
        {sourcePerformance.map((source) => <div className="admin-row" key={source.key}><span><b>{source.name}</b><small>{source._count.candidates} {fa ? 'کاندیدا' : 'candidates'} · {source._count.sourceRuns} {fa ? 'اجرای منبع' : 'source runs'}</small></span></div>)}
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
        : 'Shenoto and Dotcast discover candidates from public catalog and show pages. RSS/Atom links enter synchronization only after validation; listings without a valid feed remain in manual review. Configure explicit page URLs or a documented search template in the source JSON.'}</p>      {sources.map((source) => <div className="admin-row" key={source.id}><span><b>{source.name}</b><small>{source.providerType} · {source._count.candidates} {fa ? 'کاندیدا' : 'candidates'} · {source.enabled ? (fa ? 'فعال' : 'Enabled') : (fa ? 'غیرفعال' : 'Disabled')}</small>{source.lastError && <small>{source.lastError}</small>}</span><span className="admin-actions">
        <button type="button" onClick={() => void action(() => authenticatedRequest(`/discovery/sources/${source.id}/run`, { method: 'POST' }))}>{fa ? 'اجرای اکنون' : 'Run now'}</button>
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
    </>}

    {(tab === 'candidates' || tab === 'review' || tab === 'duplicates') && <>
      {tab !== 'duplicates' && <div className="admin-row"><input className="admin-search" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder={fa ? 'جستجو...' : 'Search…'} />
        <select className="admin-search" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">{fa ? 'همه وضعیت‌ها' : 'All statuses'}</option><option value="REVIEW">REVIEW</option><option value="APPROVED">APPROVED</option><option value="REJECTED">REJECTED</option><option value="DUPLICATE">DUPLICATE</option></select>
        <select className="admin-search" value={classification} onChange={(event) => { setClassification(event.target.value); setPage(1); }}><option value="">{fa ? 'همه طبقه‌ها' : 'All classifications'}</option><option value="DEFINITE_PERSIAN">DEFINITE_PERSIAN</option><option value="LIKELY_PERSIAN">LIKELY_PERSIAN</option><option value="UNCERTAIN">UNCERTAIN</option></select></div>}
      {candidates.map((candidate) => <div className="admin-row" key={candidate.id}><span><b>{candidate.title}</b><small>{candidate.author ?? ''} · {candidate.source?.name ?? candidate.source?.key ?? ''} · {candidate.languageClassification ?? '—'} · {candidate.languageScore ?? '—'} · {candidate.status}</small><small>{candidate.feedUrl ?? ''}</small>{candidate.lastError && <small>{candidate.lastError}</small>}</span><span className="admin-actions">
        <button type="button" onClick={() => void selectCandidate(candidate.id)}>{fa ? 'جزئیات' : 'Details'}</button>
        {tab === 'review' && <><button type="button" onClick={() => { if (!window.confirm(fa ? 'این کاندیدا تایید شود؟' : 'Approve this candidate?')) return; void action(() => authenticatedRequest(`/discovery/candidates/${candidate.id}/approve`, { method: 'POST', body: '{}' })); }}>{fa ? 'تایید' : 'Approve'}</button><button type="button" onClick={() => { if (!window.confirm(fa ? 'این کاندیدا رد شود؟' : 'Reject this candidate?')) return; void action(() => authenticatedRequest(`/discovery/candidates/${candidate.id}/reject`, { method: 'POST', body: '{}' })); }}>{fa ? 'رد' : 'Reject'}</button></>}
        {tab === 'duplicates' && <><button type="button" onClick={() => { if (!window.confirm(fa ? 'این رکورد به‌عنوان پادکست جدا ثبت شود؟' : 'Mark this as a separate podcast?')) return; void action(() => authenticatedRequest(`/discovery/duplicates/${candidate.id}/resolve`, { method: 'POST', body: '{}' })); }}>{fa ? 'جدا' : 'Mark separate'}</button><button type="button" onClick={() => { const target = window.prompt(fa ? 'شناسه پادکست مقصد' : 'Target podcast ID'); if (target && window.confirm(fa ? 'ادغام انجام شود؟' : 'Merge confirmed?')) void action(() => authenticatedRequest(`/discovery/duplicates/${candidate.id}/merge`, { method: 'POST', body: JSON.stringify({ targetPodcastId: target }) })); }}>{fa ? 'ادغام' : 'Merge'}</button></>}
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
  </section>;
}
