import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const checks = [
  ['EpisodeReaction model exists', 'apps/api/prisma/schema.prisma', /model EpisodeReaction\s*\{/],
  ['Compound key prevents duplicate reactions', 'apps/api/prisma/schema.prisma', /@@id\(\[userId, episodeId\]\)/],
  ['Reaction migration exists', 'apps/api/prisma/migrations/20261215100000_phase6_7_episode_reactions/migration.sql', /CREATE TABLE "episode_reactions"/],
  ['Public reaction summary route exists', 'apps/api/src/social/social.controller.ts', /@Get\(':episodeId\/reactions'\)/],
  ['Authenticated reaction mutation routes exist', 'apps/api/src/social/social.controller.ts', /setEpisodeReaction[\s\S]*clearEpisodeReaction/],
  ['Reaction aggregate does not return actor list', 'apps/api/src/social/social.service.ts', /episodeReactionSummary[\s\S]*groupBy/],
  ['Reaction UI is connected to episode page', 'apps/web/src/app/[locale]/episodes/[id]/page.tsx', /EpisodeReactions/],
  ['Episode sharing UI is connected', 'apps/web/src/app/[locale]/episodes/[id]/page.tsx', /ShareEpisodeButton/],
  ['Public playlist discovery remains present', 'apps/web/src/app/[locale]/explore/page.tsx', /Public playlists/],
  ['Playlist share UI exists', 'apps/web/src/app/[locale]/playlists/[slug]/page.tsx', /ShareLinkButton/],
  ['Reaction service tests exist', 'apps/api/src/social/social.service.spec.ts', /upserts a single reaction per user and episode/]
];
let failed = 0;
for (const [label, file, pattern] of checks) {
  const ok = existsSync(join(root, file)) && pattern.test(readFileSync(join(root, file), 'utf8'));
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) failed++;
}
console.log(`\n${checks.length - failed}/${checks.length} audio social checks passed.`);
if (failed) process.exitCode = 1;
