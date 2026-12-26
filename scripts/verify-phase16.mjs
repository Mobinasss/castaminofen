import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [main, health, storage, healthModule, socialModule, smoke, load, runbook, security, healthSpec, delivery] = await Promise.all([
  read('apps/api/src/main.ts'),
  read('apps/api/src/health/health.controller.ts'),
  read('apps/api/src/social/avatar-storage.service.ts'),
  read('apps/api/src/health/health.module.ts'),
  read('apps/api/src/social/social.module.ts'),
  read('scripts/ops/staging-smoke.mjs'),
  read('scripts/ops/k6-smoke.js'),
  read('docs/operations/phase-16-release-runbook-fa.md'),
  read('docs/security/phase-16-security-audit-fa.md'),
  read('apps/api/src/health/health.controller.spec.ts'),
  read('docs/release/phase-16-delivery-report-fa.md'),
]);

assert.match(main, /sslmode=require, verify-ca, or verify-full/, 'Production database TLS guard missing');
assert.match(main, /REDIS_URL must use rediss:\/\/ TLS/, 'Production Redis TLS guard missing');
assert.match(main, /req\.headers\.x-csrf-token/, 'CSRF header log redaction missing');
assert.match(main, /req\.headers\.x-metrics-token/, 'Metrics token log redaction missing');
assert.match(health, /this\.storage\.checkConnectivity\(\)/, 'Object storage readiness probe missing');
assert.match(health, /objectStorage/, 'Object storage readiness status missing');
assert.match(storage, /AbortSignal\.timeout\(3000\)/, 'Object storage probe timeout missing');
assert.match(healthModule, /SocialModule/, 'Health module must import the storage provider module');
assert.match(socialModule, /exports: \[AvatarStorageService\]/, 'Avatar storage health provider is not exported');
assert.match(smoke, /objectStorage/, 'Staging smoke test must validate object storage');
assert.match(load, /p\(95\)<750/, 'Load test p95 threshold missing');
assert.match(runbook, /restore drill/i, 'Restore drill runbook missing');
assert.match(security, /ریسک‌ها و محدودیت‌های باز/i, 'Security risks section missing');
assert.match(healthSpec, /fails readiness when object storage is unavailable/, 'Object storage readiness failure test missing');
assert.match(delivery, /Release به Production تأیید نشده است/, 'Release acceptance limitation missing');

process.stdout.write('Phase 16 static verification: 15/15 checks passed. Runtime, load, restore and staging acceptance are separate gates.\n');
