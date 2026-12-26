import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const checks = [
  ['Prisma schema: follow graph', 'apps/api/prisma/schema.prisma', ['model UserFollow', 'model UserBlock', 'model EpisodeComment', 'model EpisodeDiscussion', 'model DiscussionReply']],
  ['Prisma schema: safety and media', 'apps/api/prisma/schema.prisma', ['model SocialNotification', 'model ModerationReport', 'model AvatarUpload', 'enum ProfileVisibility', 'audioUrlSnapshot', 'audioSourceUpdatedAt']],
  ['Migration: core social tables', 'apps/api/prisma/migrations/20261210190000_phase6_social/migration.sql', ['CREATE TABLE "user_follows"', 'CREATE TABLE "user_blocks"', 'CREATE TABLE "episode_comments"', 'CREATE TABLE "episode_discussions"', 'CREATE TABLE "discussion_replies"']],
  ['Migration: safety and avatar', 'apps/api/prisma/migrations/20261210190000_phase6_social/migration.sql', ['CREATE TABLE "social_notifications"', 'CREATE TABLE "moderation_reports"', 'CREATE TABLE "avatar_uploads"', 'episode_comments_timestamp_nonnegative', 'episode_discussions_valid_range']],
  ['API: social module wired', 'apps/api/src/modules/app.module.ts', ['SocialModule']],
  ['Privacy: catalog respects private creator profiles', 'apps/api/src/catalog/catalog.service.ts', ["visibility:'PUBLIC'", "creatorProfile?.visibility === 'PUBLIC'"]],
  ['API: social service and controllers', 'apps/api/src/social/social.controller.ts', ['followStatus', 'upload-url', 'comments', 'discussions', 'notifications', 'reports']],
  ['API: signed avatar lifecycle', 'apps/api/src/social/avatar-storage.service.ts', ['signPostPolicy', 'content-length-range', 'confirmUpload', "this.sign('HEAD'", "this.sign('GET'"]],
  ['Web: timestamped community', 'apps/web/src/components/episode-community.tsx', ['timestampSeconds', 'castaminofen:seek', 'submitReply', 'ReportButton']],
  ['Web: profile and avatar', 'apps/web/src/components/profile-social.tsx', ['uploadMedia', 'upload-url', 'confirm', 'image/webp', 'toggleFollow']],
  ['Web: profile editor', 'apps/web/src/components/profile-editor.tsx', ['/users/me/profile', 'displayName', 'handle', 'bio']],
  ['Web: privacy and feed', 'apps/web/src/components/profile-privacy-settings.tsx', ['/social/me/privacy', 'visibility', 'showActivity']],
  ['Web: notifications', 'apps/web/src/components/social-notifications.tsx', ['/social/notifications', 'Mark read']],
  ['API: social service tests', 'apps/api/src/social/social.service.spec.ts', ['self-follow', 'timestamp beyond the episode duration', 'audio source revision', 'replies deeper than one level']],
  ['Docs: architecture and API', 'docs/architecture/phase-6-community-social.md', ['Timestamp integrity', 'Avatar upload lifecycle', 'Privacy and safety']],
  ['Docs: route reference', 'docs/api/phase-6-community-social.md', ['/social/feed', '/social/reports', '/profiles/:handle/avatar']]
];
let failed = 0;
for (const [name, file, needles] of checks) {
  const path = resolve(root, file);
  const content = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const missing = needles.filter((needle) => !content.includes(needle));
  if (missing.length) { failed++; console.error(`FAIL ${name}: ${missing.join(', ')}`); }
  else console.log(`PASS ${name}`);
}
const pkgPath = resolve(root, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
if (pkg.scripts?.['phase6:verify'] !== 'node scripts/verify-phase6.mjs') { failed++; console.error('FAIL root package script missing phase6:verify'); }
else console.log('PASS root package script');
console.log(`\nPhase 6 static checks: ${checks.length + 1 - failed}/${checks.length + 1}`);
if (failed) process.exitCode = 1;
