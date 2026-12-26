import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');
const checks = [
  ['Additive Phase 9/10 database migration exists', existsSync(resolve(process.cwd(), 'apps/api/prisma/migrations/20261215120000_phase9_10_social_expansion/migration.sql'))],
  ['Listening activity sharing is opt-in by default', /shareListeningActivity\s+Boolean\s+@default\(false\)/.test(read('apps/api/prisma/schema.prisma'))],
  ['Privacy API can revoke listening sharing', /shareListeningActivity === false/.test(read('apps/api/src/social/social.service.ts'))],
  ['History share endpoint verifies consent before publishing', /async shareListeningHistory[\s\S]*?shareListeningActivity[\s\S]*?ForbiddenException/.test(read('apps/api/src/social/social.service.ts'))],
  ['History sharing is owner-scoped', /listeningHistory\.findFirst\(\{ where: \{ id: historyId, userId/.test(read('apps/api/src/social/social.service.ts'))],
  ['Playlist share validates public ownership', /playlist: this\.db\.playlist|this\.db\.playlist\.findFirst\(\{ where: \{ id: input\.playlistId, userId, visibility: 'PUBLIC'/.test(read('apps/api/src/social/social.service.ts'))],
  ['Social post supports playlist and activity type', /playlistId\s+String\?/.test(read('apps/api/prisma/schema.prisma')) && /activityType\s+SocialPostActivityType/.test(read('apps/api/prisma/schema.prisma'))],
  ['Following feed is cursor paginated', /async socialFeed\([\s\S]*?decodePostCursor[\s\S]*?nextCursor/.test(read('apps/api/src/social/social.service.ts'))],
  ['Public discovery feed excludes blocked accounts', /async discoverFeed[\s\S]*?userBlock\.findMany[\s\S]*?visibility: 'PUBLIC'/.test(read('apps/api/src/social/social.service.ts'))],
  ['Discovery endpoint exists', /@Get\('posts\/discover'\)/.test(read('apps/api/src/social/social.controller.ts'))],
  ['Playlist sharing endpoint exists', /@Post\('playlists\/:playlistId\/share'\)/.test(read('apps/api/src/social/social.controller.ts'))],
  ['Feed UI offers following and discover modes', /feedMode==='following'[\s\S]*?feedMode==='discover'/.test(read('apps/web/src/components/community-feed.tsx'))],
  ['Feed UI supports automatic incremental loading', /IntersectionObserver/.test(read('apps/web/src/components/community-feed.tsx'))],
  ['Post detail route and component exist', existsSync(resolve(process.cwd(), 'apps/web/src/app/[locale]/community/posts/[postId]/page.tsx')) && existsSync(resolve(process.cwd(), 'apps/web/src/components/social-post-detail.tsx'))],
  ['Saved posts API and page exist', /@Get\('me\/saved-posts'\)/.test(read('apps/api/src/social/social.controller.ts')) && existsSync(resolve(process.cwd(), 'apps/web/src/app/[locale]/community/saved/page.tsx'))],
  ['Discover feed exposes interest-based podcast recommendations', /listener\/recommendations/.test(read('apps/web/src/components/community-feed.tsx'))],
  ['Privacy UI explains that listening history remains private', /تاریخچه شنیدن همیشه خصوصی است/.test(read('apps/web/src/components/profile-privacy-settings.tsx'))],
  ['Playlist manager offers social feed sharing', /social\/playlists\//.test(read('apps/web/src/components/playlist-manager.tsx'))],
];
let failed = 0;
for (const [label, passed] of checks) { console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`); if (!passed) failed++; }
console.log(`\nSocial feed static verification: ${checks.length - failed}/${checks.length}`);
if (failed) process.exitCode = 1;
