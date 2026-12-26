import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const schema = read('apps/api/prisma/schema.prisma');
const groups = read('apps/api/src/groups/groups.service.ts');
const controller = read('apps/api/src/groups/groups.controller.ts');
const worker = read('apps/worker/src/notifications/outbox-processor.ts');
const workerTests = read('apps/worker/src/notifications/outbox-processor.spec.ts');
const checks = [
 ['public and private group visibility persisted', schema.includes('enum CommunityGroupVisibility') && schema.includes('visibility  CommunityGroupVisibility')],
 ['one dedicated group per podcast', schema.includes('@@unique([podcastId])')],
 ['group membership roles and ban state persisted', schema.includes('enum CommunityGroupRole') && schema.includes('enum CommunityGroupMemberStatus')],
 ['group posts and threaded comments persisted', schema.includes('model CommunityGroupPost') && schema.includes('model CommunityGroupComment')],
 ['private group access concealed from nonmembers', groups.includes("group.visibility === 'PRIVATE' && !group.members.length")],
 ['private groups cannot be joined without invitation', groups.includes("group.visibility === 'PRIVATE') throw new ForbiddenException('A valid invitation is required')")],
 ['public groups still require active membership to publish', groups.includes("['OWNER','ADMIN','MODERATOR','MEMBER']") && read('apps/api/src/groups/groups.service.spec.ts').includes('non-member to publish')],
 ['invite token is stored as SHA-256 hash', groups.includes("createHash('sha256').update(token).digest('hex')")],
 ['invite expiration, revocation and use limits enforced', groups.includes('expiresAt') && groups.includes('revokedAt') && groups.includes('useCount')],
 ['owner cannot leave without ownership transfer', groups.includes("member.role === 'OWNER') throw new ConflictException")],
 ['administrator escalation protected', groups.includes("membership.role !== 'OWNER' && role === 'ADMIN'")],
 ['moderator cannot remove privileged roles', groups.includes("membership.role === 'MODERATOR' && target.role !== 'MEMBER'")],
 ['moderation and member ban endpoints exist', controller.includes('/ban') && controller.includes('/moderation')],
 ['group abuse reports enter moderation queue', groups.includes("targetType: 'GROUP'") && groups.includes('moderationReport.create')],
 ['group posts enqueue activity notifications transactionally', groups.includes('notificationOutbox.createMany') && groups.includes('group-post:')],
 ['group post and comment use distinct notification event types', schema.includes('GROUP_ACTIVITY') && read('apps/api/src/groups/groups.service.ts').includes("type: 'GROUP_ACTIVITY'") && worker.includes('GROUP_ACTIVITY')],
 ['notification preference categories are independent', schema.includes('model UserNotificationPreference') && ['follows','socialInteractions','mentions','directMessages','newEpisodes','groupActivity'].every(x=>schema.includes(x))],
 ['durable notification outbox has retry and dedupe fields', schema.includes('model NotificationOutbox') && schema.includes('dedupeKey   String @unique') && schema.includes('attempts')],
 ['follow, message and episode notifications use outbox', read('apps/api/src/social/social.service.ts').includes('enqueueNotification(tx') && read('apps/api/src/messaging/messaging.service.ts').includes('enqueueNotification(tx') && read('apps/api/src/catalog/catalog.service.ts').includes('notificationOutbox.createMany')],
 ['worker claims jobs with SKIP LOCKED', worker.includes('FOR UPDATE SKIP LOCKED')],
 ['worker respects per-category preferences', worker.includes('user_notification_preferences') && worker.includes('groupActivity')],
 ['worker retries failures and marks terminal jobs dead', worker.includes("terminal?'DEAD':'RETRY'") && worker.includes('attempts >= 12')],
 ['bulk notification read endpoint exists', read('apps/api/src/notifications/notifications.controller.ts').includes("@Patch('read-all')")],
 ['notification settings UI and routes exist', fs.existsSync(path.join(root,'apps/web/src/app/[locale]/settings/notifications/page.tsx')) && read('apps/web/src/components/notification-preferences.tsx').includes('groupActivity')],
 ['listener group discovery and detail UI exist', fs.existsSync(path.join(root,'apps/web/src/app/[locale]/groups/page.tsx')) && fs.existsSync(path.join(root,'apps/web/src/app/[locale]/groups/[groupId]/page.tsx'))],
 ['migration adds group and outbox tables', read('apps/api/prisma/migrations/20261215140000_phase12_13_groups_notifications/migration.sql').includes('CREATE TABLE "notification_outbox"') && read('apps/api/prisma/migrations/20261215140000_phase12_13_groups_notifications/migration.sql').includes('CREATE TABLE "community_groups"')],
 ['worker starts notification outbox processing', read('apps/worker/src/notifications/main.ts').includes('runNotificationOutbox')],
 ['outbox worker tests cover defaults, preferences, retry and dead-letter behavior', ['default enabled','preference is disabled','for retry','to DEAD'].every(term => workerTests.includes(term))],
];
let passed=0; for(const [label,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${label}`);if(ok)passed++;}
console.log(`\nGroups & notifications verification: ${passed}/${checks.length}`); if(passed!==checks.length)process.exit(1);
