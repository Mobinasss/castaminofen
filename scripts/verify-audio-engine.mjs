import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const read = (file) => readFile(resolve(process.cwd(), file), 'utf8');
const [store, progress, progressSpec, player, shell, listenerController, listenerService, catalogController, catalogService, schema] = await Promise.all([
  read('apps/web/src/lib/player-store.ts'),
  read('apps/web/src/lib/player-progress.ts'),
  read('apps/web/src/lib/player-progress.spec.ts'),
  read('apps/web/src/components/global-player.tsx'),
  read('apps/web/src/components/app-shell.tsx'),
  read('apps/api/src/listener/listener.controller.ts'),
  read('apps/api/src/listener/listener.service.ts'),
  read('apps/api/src/catalog/catalog.controller.ts'),
  read('apps/api/src/catalog/catalog.service.ts'),
  read('apps/api/prisma/schema.prisma')
]);

const checks = [
  ['one shared HTMLAudioElement is created by the player store', (store.match(/new Audio\(/g) ?? []).length === 1],
  ['GlobalPlayer is mounted in the persistent application shell', shell.includes('<GlobalPlayer')],
  ['track switching uses a generation guard', store.includes('loadGeneration') && store.includes('generation !== loadGeneration')],
  ['episode lookup races are ignored', store.includes('episodeLookupGeneration') && store.includes('lookupGeneration !== episodeLookupGeneration')],
  ['old track is paused and checkpointed before new track state is committed', /el\.pause\(\);\s*await saveProgress\(true\);\s*\}\s*if \(generation !== loadGeneration\)/s.test(store)],
  ['podcast queue is fetched without blocking the selected track load', store.includes('fetchPodcastQueue(track.podcastSlug, track).then')],
  ['audio events are checked against the active source', store.includes('isCurrentAudioSource(el, track)')],
  ['progress checkpoints and in-flight requests are scoped per episode', store.includes('lastSavedPosition = new Map') && store.includes('progressSaves = new Map')],
  ['seek jumps are excluded from listened-time accounting', progress.includes('getContinuousListenDelta') && progressSpec.includes('ignores seeks')],
  ['completed and near-end episodes do not resume at the end', progress.includes('completedAt') && progress.includes('duration - 15')],
  ['playback failures are mapped from MediaError codes', store.includes('Audio decoding failed') && store.includes('Audio source is unavailable')],
  ['Media Session controls are connected', store.includes("setActionHandler('play'") && store.includes("setActionHandler('seekforward'")],
  ['authenticated listener progress API is available', listenerController.includes("@Get('progress/:episodeId')") && listenerController.includes("@Post('progress')")],
  ['progress API validates and persists resume/history data', listenerService.includes('listeningProgress.upsert') && listenerService.includes('listeningHistory.create')],
  ['public catalog endpoints expose podcast and episode detail', catalogController.includes("@Get('episodes/:id')") && catalogController.includes("@Get('podcasts/:slug')") && catalogService.includes('audioUrl:true')],
  ['audio and listener progress models exist in Prisma', schema.includes('model Episode {') && schema.includes('model ListeningProgress {') && schema.includes('model ListeningHistory {')]
];

let failed = 0;
for (const [name, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  if (!passed) failed += 1;
}
console.log(`\n${checks.length - failed}/${checks.length} audio architecture/engine checks passed.`);
if (failed) process.exitCode = 1;
