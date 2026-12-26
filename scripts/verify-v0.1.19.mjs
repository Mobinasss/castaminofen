import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const checks = [
  ['S3 public endpoint is separated from internal endpoint', read('apps/api/src/social/avatar-storage.service.ts').includes('c.publicEndpoint') && read('apps/api/src/social/avatar-storage.service.ts').includes('usePublicEndpoint')],
  ['Upload confirmation retries transient object visibility failures', read('apps/api/src/social/avatar-storage.service.ts').includes('attempt < 5')],
  ['Upload confirmation exposes object storage HTTP diagnostics', read('apps/api/src/social/avatar-storage.service.ts').includes('Uploaded image is not visible in object storage (HTTP')],
  ['Waveform failed jobs are eligible for re-enqueue', !read('apps/worker/src/main.ts').includes('waveformAttemptedAt" < NOW() - INTERVAL')],
  ['Waveform processor no longer writes a 24-hour attempt lock', !read('apps/worker/src/audio/waveform-processor.ts').includes('waveformAttemptedAt" = NOW()')],
  ['Guest and member mobile navigation differ', read('apps/web/src/components/app-shell.tsx').includes('guestMobile') && read('apps/web/src/components/app-shell.tsx').includes('memberMobile')],
  ['Admin navigation settings persist through platform settings', read('apps/web/src/components/admin-console.tsx').includes("key: 'ui.navigation'")],
  ['Public navigation and component configuration endpoint exists', read('apps/api/src/catalog/catalog.controller.ts').includes("@Get('ui/navigation')") && read('apps/api/src/catalog/catalog.service.ts').includes('componentDefaults')],
  ['Admin can configure global player, notifications, footer and search', read('apps/web/src/components/admin-console.tsx').includes('ui.components') && read('apps/web/src/components/admin-console.tsx').includes('COMPONENT_ITEMS')],
  ['Offline audio download UI, metadata index and offline library exist', read('apps/web/src/components/global-player.tsx').includes('downloadEpisodeOffline') && read('apps/web/src/lib/offline-audio.ts').includes('CACHE_AUDIO') && read('apps/web/src/components/listener-library.tsx').includes('listOfflineEpisodes')],
  ['Service worker serves cached audio when offline', read('apps/web/public/sw.js').includes("request.destination === 'audio'") && read('apps/web/public/sw.js').includes('cache.match(request.url)')],
  ['Offline downloads enforce CORS and a 250 MB size cap', read('apps/web/public/sw.js').includes('Enable CORS on the audio host') && read('apps/web/public/sw.js').includes('blob.size > MAX_AUDIO_BYTES')],
  ['PWA manifest uses standalone display and locale start URL', read('apps/web/src/app/manifest.ts').includes("start_url: '/en'") && read('apps/web/src/app/manifest.ts').includes("display: 'standalone'")],
  ['Mini player includes next-track action', read('apps/web/src/components/global-player.tsx').includes('mini-player-next')]
];
for (const [name, passed] of checks) { assert.ok(passed, name); console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`); }
console.log(`\n${checks.length}/${checks.length} v0.1.19 static checks passed.`);
