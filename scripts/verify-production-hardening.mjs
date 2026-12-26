import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const staticChecks = [
  ['JSON body parser is explicitly bounded', 'apps/api/src/main.ts', /bodyParser:\s*false[\s\S]*useBodyParser\('json',\s*\{\s*limit:\s*'256kb'/],
  ['Production origin validation requires HTTPS', 'apps/api/src/main.ts', /parsed\.protocol === 'https:'/],
  ['Production requires a Redis URL', 'apps/api/src/main.ts', /Production REDIS_URL must use rediss:\/\/ TLS/],
  ['Production object storage requires HTTPS', 'apps/api/src/main.ts', /Production S3_ENDPOINT must be a valid HTTPS URL/],
  ['Swagger is disabled by default in production', 'apps/api/src/main.ts', /NODE_ENV !== 'production' \|\| process\.env\.ENABLE_PRODUCTION_API_DOCS/],
  ['Sensitive request fields are redacted', 'apps/api/src/main.ts', /req\.body\.refreshToken[\s\S]*req\.body\.resetToken/],
  ['Sensitive social writes have route-level throttles', 'apps/api/src/social/social.controller.ts', /@Throttle\(\{ default: \{ limit: 5, ttl: 60000 \} \}\)/],
  ['Metrics endpoint requires configured token', 'apps/api/src/health/health.controller.ts', /API_METRICS_TOKEN[\s\S]*timingSafeEqual/],
  ['Liveness and readiness endpoints remain present', 'apps/api/src/health/health.controller.ts', /@Get\('live'\)[\s\S]*@Get\('ready'\)/],
  ['Web security headers are configured', 'apps/web/next.config.ts', /X-Content-Type-Options[\s\S]*X-Frame-Options[\s\S]*Referrer-Policy/],
  ['Audio preload stays metadata-only', 'apps/web/src/lib/player-store.ts', /audio\.preload = 'metadata'/],
  ['API rate limit uses shared Redis storage', 'apps/api/src/modules/app.module.ts', /RedisThrottlerStorageModule[\s\S]*storage/],
  ['Multipart completion uses storage ListParts as authority', 'apps/api/src/social/avatar-storage.service.ts', /multipartListParts[\s\S]*listedSorted[\s\S]*sorted/],
  ['Multipart recovery state is persisted', 'apps/api/prisma/schema.prisma', /storageCompletedAt[\s\S]*abortRequestedAt[\s\S]*lastError/]
];
let failed = 0;
for (const [label, file, pattern] of staticChecks) {
  const ok = existsSync(join(root, file)) && pattern.test(readFileSync(join(root, file), 'utf8'));
  console.log(`${ok ? 'PASS' : 'FAIL'} [static] ${label}`);
  if (!ok) failed++;
}
console.log(`\nStatic source checks: ${staticChecks.length - failed}/${staticChecks.length} passed.`);
console.log('Unit tests: not claimed by this script; run pnpm test.');
console.log('Integration tests: not claimed by this script; requires live PostgreSQL, Redis, S3/MinIO, and API/worker processes.');
console.log('Browser E2E: not claimed by this script; requires a running web app and browser automation infrastructure.');
console.log('Production deployment: not claimed by this script; verify HTTPS endpoints, migrations, health/readiness, storage connectivity, and worker readiness separately.');
if (failed) process.exitCode = 1;
