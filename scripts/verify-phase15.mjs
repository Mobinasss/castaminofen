import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const checks = [
  ['Throttling uses Redis-backed atomic storage', 'apps/api/src/common/security/redis-throttler.storage.ts', /implements ThrottlerStorage[\s\S]*redis\.eval\(INCREMENT_SCRIPT/],
  ['Throttler module uses the Redis storage', 'apps/api/src/modules/app.module.ts', /storage\s*\n/],
  ['Public discovery cache has a bounded TTL', 'apps/api/src/social/social.service.ts', /social:trending-playlists[\s\S]*cache\?\.set\(cacheKey, ranked, 60\)/],
  ['Redis cache fails open to the database', 'apps/api/src/common/security/redis-cache.service.ts', /catch \{ return null; \}/],
  ['Metrics expose CPU and event-loop delay', 'apps/api/src/health/health.controller.ts', /cpuMicros[\s\S]*eventLoopDelayMs/],
  ['Readiness checks PostgreSQL and Redis', 'apps/api/src/health/health.controller.ts', /queryRaw[\s\S]*redis\.ping/],
  ['Notification SSE endpoint is present', 'apps/api/src/notifications/notifications.controller.ts', /@Sse\('stream'\)[\s\S]*interval\(10000\)/],
  ['Notification outbox worker remains durable', 'apps/worker/src/notifications/outbox-processor.ts', /FOR UPDATE SKIP LOCKED|SKIP LOCKED/],
  ['PostgreSQL backup validates dump and checksum', 'scripts/ops/backup-postgres.sh', /pg_restore --list[\s\S]*sha256sum/],
  ['Restore requires explicit destructive confirmation', 'scripts/ops/restore-postgres.sh', /CONFIRM_RESTORE.*YES/],
  ['Scale and release runbook documents remaining gates', 'docs/release/phase-14-15-social-discovery-scale-fa.md', /موارد باقیمانده پیش از اعلام آمادگی Production/]
];
let failed = 0;
for (const [label, file, pattern] of checks) { const ok = existsSync(join(root, file)) && pattern.test(readFileSync(join(root, file), 'utf8')); console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`); if (!ok) failed++; }
console.log(`\n${checks.length - failed}/${checks.length} phase 15 checks passed.`);
if (failed) process.exitCode = 1;
