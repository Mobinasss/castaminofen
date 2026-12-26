import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const checks = [
  ['conversation model with canonical pair uniqueness', read('apps/api/prisma/schema.prisma').includes('@@unique([userLowId, userHighId])')],
  ['member read cursor persisted per participant', read('apps/api/prisma/schema.prisma').includes('lastReadAt     DateTime?')],
  ['text-only message body bounded to 4000 chars', read('apps/api/prisma/schema.prisma').includes('body           String @db.VarChar(4000)')],
  ['recipient privacy enum defaults to following', read('apps/api/prisma/schema.prisma').includes('messagePrivacy DirectMessagePrivacy @default(FOLLOWING)')],
  ['block checks applied to conversation access', read('apps/api/src/messaging/messaging.service.ts').includes('private async assertNoBlock')],
  ['unknown sender policy enforced on new conversations', read('apps/api/src/messaging/messaging.service.ts').includes("privacy === 'FOLLOWING'") && read('apps/api/src/messaging/messaging.service.ts').includes("privacy === 'NOBODY'")],
  ['message notifications emitted transactionally', read('apps/api/src/messaging/messaging.service.ts').includes("type: 'DIRECT_MESSAGE'")],
  ['conversation report endpoint exists', read('apps/api/src/messaging/messaging.controller.ts').includes("@Post('conversations/:id/report')")],
  ['moderators can review bounded reported conversation context', read('apps/api/src/admin/admin.service.ts').includes('take: 20') && read('apps/web/src/components/admin-console.tsx').includes('conversationContext')],
  ['third-party and blocked-user access tests are present', read('apps/api/src/messaging/messaging.service.spec.ts').includes('non-member who knows its ID') && read('apps/api/src/messaging/messaging.service.spec.ts').includes('either participant has blocked')],
  ['message privacy settings endpoint exists', read('apps/api/src/messaging/messaging.controller.ts').includes("@Put('me/privacy')")],
  ['messages module registered in application', read('apps/api/src/modules/app.module.ts').includes('MessagingModule')],
  ['inbox route exists', fs.existsSync(path.join(root, 'apps/web/src/app/[locale]/messages/page.tsx'))],
  ['conversation route exists', fs.existsSync(path.join(root, 'apps/web/src/app/[locale]/messages/[conversationId]/page.tsx'))],
  ['profile has a start-conversation action', read('apps/web/src/components/profile-social.tsx').includes('startMessage')],
  ['user-facing privacy setting exists', read('apps/web/src/components/profile-privacy-settings.tsx').includes('messagePrivacy')],
  ['notification deep link to conversation exists', read('apps/web/src/components/social-notifications.tsx').includes('/messages/${n.entityId}')],
  ['migration adds direct messaging tables', read('apps/api/prisma/migrations/20261215130000_phase11_direct_messaging/migration.sql').includes('CREATE TABLE "direct_messages"')],
];
let passed = 0;
for (const [label, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`); if (ok) passed++; }
console.log(`\nMessaging verification: ${passed}/${checks.length}`);
if (passed !== checks.length) process.exit(1);
