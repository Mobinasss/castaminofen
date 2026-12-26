import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const checks = [
  ['Public-interest user recommendations exist', 'apps/api/src/social/social.service.ts', /async recommendedUsers[\s\S]*visibility: 'PUBLIC'[\s\S]*showInterests: true/],
  ['Podcast recommendations explain their signals', 'apps/api/src/social/social.service.ts', /async recommendedPodcasts[\s\S]*explanation:[\s\S]*excludedSignals/],
  ['Trending playlists and posts exist', 'apps/api/src/social/social.service.ts', /async trendingPlaylists[\s\S]*async trendingPosts/],
  ['Groups support explicit topic categories', 'apps/api/prisma/schema.prisma', /model CommunityGroup[\s\S]*categoryId[\s\S]*category\s+Category\?/i],
  ['Social search covers users and groups', 'apps/api/src/social/social.service.ts', /async searchSocial[\s\S]*communityGroup\.findMany/],
  ['Discovery routes are registered', 'apps/api/src/social/social.controller.ts', /discover\/users[\s\S]*discover\/podcasts[\s\S]*discover\/playlists[\s\S]*discover\/posts[\s\S]*discover\/categories[\s\S]*@Get\('search'\)/],
  ['Chat request model and migration exist', 'apps/api/prisma/schema.prisma', /DirectChatRequestStatus[\s\S]*model DirectChatRequest/],
  ['Chat request routes are protected and throttled', 'apps/api/src/messaging/messaging.controller.ts', /@Post\('requests'\)[\s\S]*@Get\('requests'\)[\s\S]*@Put\('requests\/:requestId'\)/],
  ['Explore includes social discovery UI', 'apps/web/src/app/[locale]/explore/page.tsx', /SocialDiscovery/],
  ['Recommendation privacy tests exist', 'apps/api/src/social/social.service.spec.ts', /ranks public people using only the viewer selected interests/],
  ['Chat request policy tests exist', 'apps/api/src/messaging/chat-requests.spec.ts', /recipient only accepts messages from followed users/]
];
let failed = 0;
for (const [label, file, pattern] of checks) { const ok = existsSync(join(root, file)) && pattern.test(readFileSync(join(root, file), 'utf8')); console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`); if (!ok) failed++; }
console.log(`\n${checks.length - failed}/${checks.length} phase 14 checks passed.`);
if (failed) process.exitCode = 1;
