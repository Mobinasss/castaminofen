import process from 'node:process';

const apiBase = (process.env.STAGING_API_BASE_URL ?? '').replace(/\/$/, '');
const webUrl = process.env.STAGING_WEB_URL;
if (!apiBase) throw new Error('STAGING_API_BASE_URL is required (for example https://api.staging.example.com/api/v1)');
if (!apiBase.startsWith('https://') && process.env.ALLOW_INSECURE_STAGING !== 'true') {
  throw new Error('Staging API must use HTTPS. Set ALLOW_INSECURE_STAGING=true only for an isolated local test.');
}
if (webUrl && !webUrl.startsWith('https://') && process.env.ALLOW_INSECURE_STAGING !== 'true') {
  throw new Error('Staging web URL must use HTTPS.');
}

async function check(url, expectedStatuses = [200]) {
  const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
  if (!expectedStatuses.includes(response.status)) {
    throw new Error(`${url} returned HTTP ${response.status}; expected ${expectedStatuses.join(', ')}`);
  }
  return response;
}

const liveResponse = await check(`${apiBase}/health/live`);
const livePayload = await liveResponse.json();
const live = livePayload?.data ?? livePayload;
if (live?.status !== 'ok' || live?.service !== 'api') throw new Error('API liveness payload is invalid');

const readyResponse = await check(`${apiBase}/health/ready`);
const readyPayload = await readyResponse.json();
const ready = readyPayload?.data ?? readyPayload;
if (ready?.status !== 'ready') throw new Error(`API readiness is not ready: ${JSON.stringify(ready?.checks ?? {})}`);
for (const dependency of ['database', 'redis', 'objectStorage']) {
  if (ready?.checks?.[dependency] !== 'ok') throw new Error(`Readiness dependency ${dependency} is not healthy`);
}

if (webUrl) {
  const response = await check(webUrl);
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html')) throw new Error('Staging web response is not HTML');
}

process.stdout.write(`${JSON.stringify({ result: 'passed', api: apiBase, web: webUrl ?? 'not-configured', dependencies: ready.checks })}\n`);
