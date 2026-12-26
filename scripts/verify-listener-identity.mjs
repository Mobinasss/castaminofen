import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const checks = [
  ['Additive Phase 8 migration', 'apps/api/prisma/migrations/20261215110000_phase8_listener_identity/migration.sql', ['coverKey', 'showInterests', 'showSubscriptions', 'showPlaylists', 'ADD COLUMN']],
  ['Profile schema contains cover and privacy flags', 'apps/api/prisma/schema.prisma', ['coverKey', 'showInterests', 'showSubscriptions', 'showPlaylists']],
  ['Cover upload routes', 'apps/api/src/social/social.controller.ts', ["me/cover/upload-url", "me/cover/confirm", "@Delete('me/cover')", "@Get(':handle/cover')"]],
  ['Cover uploads are owner-scoped', 'apps/api/src/social/avatar-storage.service.ts', ['profile-covers' , 'expectedPrefix', "kind === 'cover'"]],
  ['Interests API validates active categories', 'apps/api/src/social/social.service.ts', ['async myInterests', 'async updateInterests', 'categoryIds', 'isActive: true']],
  ['Blocked users management endpoint', 'apps/api/src/social/social.controller.ts', ["Get('me/blocked')"]],
  ['Public profile honors interest/subscription/playlist privacy', 'apps/api/src/social/social.service.ts', ['profile.showInterests', 'profile.showSubscriptions', 'profile.showPlaylists', 'favoritePodcasts', 'favoriteCreators', 'publicPlaylists']],
  ['Privacy DTO includes all profile sections', 'apps/api/src/social/social.dto.ts', ['showInterests', 'showSubscriptions', 'showPlaylists']],
  ['Interest editor exists', 'apps/web/src/components/profile-interests-editor.tsx', ['/social/me/interests', 'categoryIds']],
  ['Blocked users manager exists', 'apps/web/src/components/blocked-users-manager.tsx', ['/social/me/blocked', 'DELETE']],
  ['Profile UI renders cover and favorite sections', 'apps/web/src/app/[locale]/profiles/[handle]/page.tsx', ['profile-cover', 'Listening interests', 'Favorite podcasts', 'Favorite creators', 'Public playlists']],
  ['Social UI has follow lists and cover controls', 'apps/web/src/components/profile-social.tsx', ['followers', 'following', 'Upload cover', '/social/me/${kind}']],
  ['Account dashboard exposes profile management', 'apps/web/src/components/listener-dashboard.tsx', ['ProfileInterestsEditor', 'BlockedUsersManager']],
  ['CI runs listener identity verifier', '.github/workflows/ci.yml', ['verify-listener-identity.mjs']],
];
let failed = 0;
for (const [name, file, needles] of checks) {
  const path = resolve(root, file);
  const content = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const missing = needles.filter((needle) => !content.includes(needle));
  if (missing.length) { failed++; console.error(`FAIL ${name}: ${missing.join(', ')}`); }
  else console.log(`PASS ${name}`);
}
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
if (pkg.scripts?.['listener-identity:verify'] !== 'node scripts/verify-listener-identity.mjs') { failed++; console.error('FAIL package script registration'); }
else console.log('PASS package script registration');
console.log(`\nListener identity static checks: ${checks.length + 1 - failed}/${checks.length + 1}`);
if (failed) process.exitCode = 1;
