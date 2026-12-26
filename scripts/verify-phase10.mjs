import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const root = process.cwd();
const checks = [
  ['SocialPost Prisma model', 'apps/api/prisma/schema.prisma', /model SocialPost\s*\{/],
  ['Social post like uniqueness', 'apps/api/prisma/schema.prisma', /@@id\(\[postId, userId\]\)/],
  ['Additive Phase 10 migration', 'apps/api/prisma/migrations/20261214230000_phase10_social_posts/migration.sql', /CREATE TABLE "social_posts"/],
  ['Cursor-paginated social feed', 'apps/api/src/social/social.service.ts', /async socialFeed\(/],
  ['Post create and ownership endpoints', 'apps/api/src/social/social.controller.ts', /createPost\(/],
  ['Post likes and reposts', 'apps/api/src/social/social.controller.ts', /likePost\(/],
  ['Post comments', 'apps/api/src/social/social.controller.ts', /createPostComment\(/],
  ['Episode attachment search API', 'apps/api/src/catalog/catalog.service.ts', /async searchEpisodes\(/],
  ['Timestamp deep-link support', 'apps/web/src/app/[locale]/episodes/[id]/page.tsx', /startAtSeconds/],
  ['Community page', 'apps/web/src/app/[locale]/community/page.tsx', /CommunityFeed/],
  ['Community composer and feed', 'apps/web/src/components/community-feed.tsx', /feedMode[\s\S]*?social\/posts\//],
  ['Community navigation', 'apps/web/src/components/app-shell.tsx', /community/],
  ['Profile social activity', 'apps/web/src/app/[locale]/profiles/[handle]/page.tsx', /Social activity/],
  ['Phase 10 tests', 'apps/api/src/social/social.service.spec.ts', /stable compound cursor/]
];
let failed = 0;
for (const [label, file, pattern] of checks) {
  const path = resolve(root, file);
  const pass = existsSync(path) && pattern.test(readFileSync(path, 'utf8'));
  console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
  if (!pass) failed++;
}
console.log(`\nPhase 10 static verification: ${checks.length - failed}/${checks.length}`);
if (failed) process.exitCode = 1;
