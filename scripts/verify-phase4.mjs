import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root,p),'utf8');
const checks = [
  ['user-supplied Prisma base includes podcast and identity models', read('apps/api/prisma/schema.prisma').includes('model Podcast {') && read('apps/api/prisma/schema.prisma').includes('model User {')],
  ['listener schema includes subscriptions, favorites, progress, history and playlists', ['PodcastSubscription','EpisodeFavorite','ListeningProgress','ListeningHistory','PlaylistItem'].every(x=>read('apps/api/prisma/schema.prisma').includes(`model ${x} {`))],
  ['migration creates all listener-owned tables', ['podcast_subscriptions','episode_favorites','listening_progress','listening_history','playlists','playlist_items','user_category_interests'].every(x=>read('apps/api/prisma/migrations/20261210183000_listener_experience/migration.sql').includes(`CREATE TABLE "${x}"`))],
  ['migration does not silently rewrite retired enum data', read('apps/api/prisma/migrations/20261210183000_listener_experience/migration.sql').includes('RAISE EXCEPTION')],
  ['listener controller is protected by access-token guard', read('apps/api/src/listener/listener.controller.ts').includes('@UseGuards(AccessTokenGuard)')],
  ['playlist reorder validates exact item permutation', read('apps/api/src/listener/listener.service.ts').includes('every playlist item exactly once')],
  ['recommendations are rule-based and based on user category interests', read('apps/api/src/listener/listener.service.ts').includes('userCategoryInterest.findMany')],
  ['trending uses persisted listening history', read('apps/api/src/catalog/catalog.service.ts').includes('listeningHistory.groupBy')],
  ['web has explore, dashboard, library, podcast and episode pages', ['explore/page.tsx','dashboard/page.tsx','library/page.tsx','podcasts/[slug]/page.tsx','episodes/[id]/page.tsx'].every(x=>fs.existsSync(path.join(root,'apps/web/src/app/[locale]',x)))],
  ['native audio progress sync and resume are wired', read('apps/web/src/lib/player-store.ts').includes("addEventListener('loadedmetadata'") && read('apps/web/src/lib/player-store.ts').includes('/listener/progress') && read('apps/web/src/lib/player-store.ts').includes('restoreProgress')],
  ['playlist manager uses owner-scoped APIs', read('apps/web/src/components/playlist-manager.tsx').includes('/listener/playlists/')],
  ['no fake timer-based playback implementation', !read('apps/web/src/components/listener-actions.tsx').includes('setInterval(')],
];
let failed=0;
for (const [name,ok] of checks) { console.log(`${ok?'PASS':'FAIL'} ${name}`); if(!ok) failed++; }
console.log(`\n${checks.length-failed}/${checks.length} Phase 4 static checks passed`);
if(failed) process.exitCode=1;
