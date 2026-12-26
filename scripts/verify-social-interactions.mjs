import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');
const schema = read('apps/api/prisma/schema.prisma');
const service = read('apps/api/src/social/social.service.ts');
const controller = read('apps/api/src/social/social.controller.ts');
const checks = [
  ['Post saves enforce one save per user and post', /model SocialPostSave[\s\S]*?@@id\(\[postId, userId\]\)/.test(schema)],
  ['Comment reactions enforce one reaction per user and comment', /model SocialPostCommentReaction[\s\S]*?@@id\(\[commentId, userId\]\)/.test(schema)],
  ['Comment reaction values are allow-listed', /reaction" IN \('LIKE','LOVE','LAUGH','INSIGHTFUL'\)/.test(read('apps/api/prisma/migrations/20261215120000_phase9_10_social_expansion/migration.sql'))],
  ['Mentions have unique target/user constraints', /model SocialPostMention[\s\S]*?@@unique\(\[postId, mentionedUserId\]\)[\s\S]*?@@unique\(\[commentId, mentionedUserId\]\)/.test(schema)],
  ['Mentions create deduplicated notifications', /createPostMentions[\s\S]*?socialPostMention\.createMany[\s\S]*?notificationOutbox\.createMany[\s\S]*?POST_MENTION[\s\S]*?COMMENT_MENTION/.test(service)],
  ['Post editing checks ownership', /async updatePost[\s\S]*?authorId: userId/.test(service)],
  ['Post deletion is soft-deletion and owner-scoped', /async deletePost[\s\S]*?authorId: userId[\s\S]*?deletedAt: new Date\(\)/.test(service)],
  ['Comment editing checks ownership', /async updatePostComment[\s\S]*?authorId: userId/.test(service)],
  ['Comment deletion is soft-deletion and owner-scoped', /async deletePostComment[\s\S]*?authorId: userId[\s\S]*?deletedAt: new Date\(\)/.test(service)],
  ['Reposts support an optional commentary field', /model SocialPostRepost[\s\S]*?comment\s+String\?/.test(schema) && /comment: comment\?\.trim\(\)/.test(service)],
  ['Comment reactions use an atomic upsert', /async reactToPostComment[\s\S]*?socialPostCommentReaction\.upsert/.test(service)],
  ['Post and comment reporting are supported', /POST_COMMENT/.test(read('apps/api/src/social/social.dto.ts')) && /input\.targetType === 'POST_COMMENT'/.test(service)],
  ['Moderators can hide and restore reported posts and comments with audit logging', /moderationHiddenAt/.test(schema) && /moderateSocialPost\(/.test(read('apps/api/src/admin/admin.service.ts')) && /moderateSocialPostComment\(/.test(read('apps/api/src/admin/admin.service.ts')) && /moderation\.social_post_hidden/.test(read('apps/api/src/admin/admin.service.ts'))],
  ['Moderation reports remain available to authorized moderators', existsSync(resolve(process.cwd(), 'apps/api/src/admin/admin.controller.ts')) && /@Get\('reports'\)[\s\S]*?@RequireAdminRoles\('SUPER_ADMIN','PLATFORM_ADMIN','MODERATOR'\)/.test(read('apps/api/src/admin/admin.controller.ts'))],
  ['Sensitive social endpoints are rate limited', /@Post\('posts'\) @Throttle/.test(controller) && /@Post\('reports'\) @Throttle/.test(controller) && /@Post\('post-comments\/:commentId\/reaction'\) @Throttle/.test(controller)],
  ['Automated tests cover private listening history and conflicting attachments', /keeps listening history private/.test(read('apps/api/src/social/social.service.spec.ts')) && /multiple attached content types/.test(read('apps/api/src/social/social.service.spec.ts'))],
  ['Frontend exposes save, repost-with-comment and comment moderation actions', /toggleSave/.test(read('apps/web/src/components/community-feed.tsx')) && /repostWithComment/.test(read('apps/web/src/components/community-feed.tsx')) && /reportComment/.test(read('apps/web/src/components/community-feed.tsx'))],
];
let failed = 0;
for (const [label, passed] of checks) { console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`); if (!passed) failed++; }
console.log(`\nSocial interactions static verification: ${checks.length - failed}/${checks.length}`);
if (failed) process.exitCode = 1;
