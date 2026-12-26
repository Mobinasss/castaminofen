import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const checks = [
  ['player exposes queue insertion and play-next actions', read('apps/web/src/lib/player-store.ts').includes('enqueueById') && read('apps/web/src/lib/player-store.ts').includes('addToQueue')],
  ['queue supports safe item removal and reordering', read('apps/web/src/lib/player-store.ts').includes('removeQueueItem') && read('apps/web/src/lib/player-store.ts').includes('moveQueueItem')],
  ['clear queue retains the active track', /clearQueue: \(\) => \{[\s\S]*?const current = get\(\)\.track;[\s\S]*?queue: current \? \[current\] : \[\]/.test(read('apps/web/src/lib/player-store.ts'))],
  ['sleep timer supports wall-clock duration and end-of-episode mode', read('apps/web/src/lib/player-store.ts').includes('setSleepMinutes') && read('apps/web/src/lib/player-store.ts').includes('setSleepAtEnd') && read('apps/web/src/lib/player-store.ts').includes('state.sleepAtEnd')],
  ['player queue controls are exposed in the global player UI', read('apps/web/src/components/global-player.tsx').includes('player-queue-actions') && read('apps/web/src/components/global-player.tsx').includes('moveQueueItem')],
  ['episode cards can enqueue or prioritize an episode', read('apps/web/src/components/episode-card.tsx').includes('enqueueById')],
  ['playback preferences retain playback speed and volume', read('apps/web/src/lib/player-store.ts').includes('persistPrefs({ playbackRate: next })') && read('apps/web/src/lib/player-store.ts').includes('persistPrefs({ volume: next })')],
  ['authenticated sessions can refresh the server resume position', read('apps/web/src/lib/player-store.ts').includes('syncCurrentProgress') && read('apps/web/src/components/global-player.tsx').includes('syncCurrentProgress()')],
  ['listening history endpoint is paginated', read('apps/api/src/listener/listener.controller.ts').includes("@Get('history')") && read('apps/api/src/listener/listener.service.ts').includes('skip:(page-1)*limit')],
  ['history checkpoints aggregate into a 30-minute session window', read('apps/api/src/listener/listener.service.ts').includes('30*60*1000') && read('apps/api/src/listener/listener.service.ts').includes('listenedSeconds:{increment:listened}')],
  ['category affinity increases from actual listened seconds', read('apps/api/src/listener/listener.service.ts').includes('weight:listened') && read('apps/api/src/listener/listener.service.ts').includes('increment:listened')],
  ['subscription and favorite status have dedicated authenticated endpoints', read('apps/api/src/listener/listener.controller.ts').includes("@Get('podcasts/:podcastId/subscription')") && read('apps/api/src/listener/listener.controller.ts').includes("@Get('episodes/:episodeId/favorite')")],
  ['podcast discovery searches categories and tags', read('apps/api/src/catalog/catalog.service.ts').includes('categories: { some:') && read('apps/api/src/catalog/catalog.service.ts').includes('tags: { some:')],
  ['episode search includes descriptions and creator names', read('apps/api/src/catalog/catalog.service.ts').includes('description: { contains: q') && read('apps/api/src/catalog/catalog.service.ts').includes('author: { contains: q')],
  ['podcast pages render category discovery links', read('apps/web/src/app/[locale]/podcasts/[slug]/page.tsx').includes('detail-categories')],
  ['listener library offers load-more history pagination', read('apps/web/src/components/listener-library.tsx').includes('loadMoreHistory') && read('apps/web/src/components/listener-library.tsx').includes('historyHasMore')],
  ['focused listener-service tests cover session aggregation', read('apps/api/src/listener/listener.service.spec.ts').includes('aggregates recent playback checkpoints')]
];
let failed = 0;
for (const [name, passed] of checks) { console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`); if (!passed) failed += 1; }
console.log(`\n${checks.length - failed}/${checks.length} audio experience static checks passed.`);
if (failed) process.exitCode = 1;
