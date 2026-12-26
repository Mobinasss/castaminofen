import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const checks = [
  ['Persian SUPER_ADMIN guide', 'docs/setup/admin-user-fa.md', ['pnpm admin:bootstrap', 'SUPER_ADMIN', 'Argon2id', 'audit_logs']],
  ['Pinned pnpm lockfile is present', 'pnpm-lock.yaml', ['lockfileVersion:']],
  ['Production readiness runbook', 'docs/architecture/phase-8-quality-production.md', ['Release gates', 'JWT_ACCESS_SECRET', 'health/ready', 'restore rehearsal']],
  ['Phase 8 delivery report', 'docs/release/phase-8-delivery-report.md', ['Not claimed as complete', 'pnpm-lock.yaml']],
  ['Production environment validation', 'apps/api/src/main.ts', ["process.env.NODE_ENV === 'production'", 'IP_HASH_SECRET', 'WEB_ORIGIN']],
  ['API development compiles with TypeScript metadata before boot', 'apps/api/package.json', ['node scripts/dev.mjs']],
  ['API dev runner uses TypeScript watch compilation and starts compiled output', 'apps/api/scripts/dev.mjs', ['--watch', 'tsconfig.json', 'dist/main.js', 'Found (\\d+) errors?\\.']],
  ['Nest decorator metadata is enabled in API compiler config', 'apps/api/tsconfig.json', ['"experimentalDecorators": true', '"emitDecoratorMetadata": true']],
  ['Liveness and readiness endpoints', 'apps/api/src/health/health.controller.ts', ["@Get('live')", "@Get('ready')", 'SELECT 1']],
  ['Argon2id password hashing', 'apps/api/src/auth/auth.service.ts', ['argon2id', 'memoryCost']],
  ['Admin roles checked against database', 'apps/api/src/common/guards/admin-roles.guard.ts', ['scope: \'GLOBAL\'', 'Platform administrator access required']],
  ['SUPER_ADMIN is seeded by base migration', 'apps/api/prisma/migrations/20261210120000_identity_and_rbac/migration.sql', ["'SUPER_ADMIN'", "'GLOBAL'"]],
  ['Repeatable super-admin bootstrap seed exists', 'apps/api/scripts/seed-super-admin.ts', ['INITIAL_PASSWORD_HASH', 'argon2id', 'SUPER_ADMIN', 'GLOBAL', 'userRole.findUnique', 'admin.super_admin_granted']],
  ['Super-admin bootstrap command is registered', 'apps/api/package.json', ['admin:bootstrap', 'seed-super-admin.ts']],
  ['Root admin bootstrap command is registered', 'package.json', ['admin:bootstrap']],
  ['Phase 8 verifier registered', 'package.json', ['phase8:verify', 'verify-phase8.mjs']],
  ['CI runs all phase verifiers', '.github/workflows/ci.yml', ['verify-phase5.mjs', 'verify-phase6.mjs', 'verify-phase7.mjs', 'verify-phase8.mjs']],
];
let failed = 0;
for (const [name, file, needles] of checks) {
  const path = resolve(root, file);
  const content = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const missing = needles.filter((needle) => !content.includes(needle));
  if (missing.length) {
    failed += 1;
    console.error(`FAIL ${name}: ${missing.join(', ')}`);
  } else {
    console.log(`PASS ${name}`);
  }
}
const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
if (packageJson.scripts?.['phase8:verify'] !== 'node scripts/verify-phase8.mjs') {
  failed += 1;
  console.error('FAIL phase8 script registration');
} else {
  console.log('PASS phase8 script registration');
}
if (!existsSync(resolve(root, 'pnpm-lock.yaml'))) {
  console.warn('WARN pnpm-lock.yaml is absent; GitHub Actions will stop at its intentional lockfile prerequisite.');
}
console.log(`\nPhase 8 static checks: ${checks.length + 1 - failed}/${checks.length + 1}`);
if (failed) process.exitCode = 1;
