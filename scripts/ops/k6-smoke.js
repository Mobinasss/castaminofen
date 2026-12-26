import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const failures = new Rate('failed_checks');
const readinessDuration = new Trend('readiness_duration', true);
const base = (__ENV.STAGING_API_BASE_URL || '').replace(/\/$/, '');
if (!base) throw new Error('Set STAGING_API_BASE_URL to the versioned API base URL.');
if (!base.startsWith('https://') && __ENV.ALLOW_INSECURE_STAGING !== 'true') {
  throw new Error('HTTPS is required. ALLOW_INSECURE_STAGING=true is only for isolated local tests.');
}

export const options = {
  stages: [
    { duration: '1m', target: 10 },
    { duration: '3m', target: 30 },
    { duration: '2m', target: 30 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<750'],
    failed_checks: ['rate<0.01'],
    readiness_duration: ['p(95)<1000'],
  },
};

export default function () {
  const live = http.get(`${base}/health/live`, { timeout: '5s', tags: { endpoint: 'live' } });
  const liveOk = check(live, { 'liveness returns 200': r => r.status === 200 });
  failures.add(!liveOk);

  const started = Date.now();
  const ready = http.get(`${base}/health/ready`, { timeout: '8s', tags: { endpoint: 'ready' } });
  readinessDuration.add(Date.now() - started);
  let readyPayload = {};
  try { const payload = ready.json(); readyPayload = payload?.data ?? payload; } catch { /* failed check below */ }
  const readyOk = check(ready, {
    'readiness returns 200': r => r.status === 200,
    'all readiness dependencies healthy': () => ['database', 'redis', 'objectStorage'].every(key => readyPayload?.checks?.[key] === 'ok'),
  });
  failures.add(!readyOk);
  sleep(1);
}
