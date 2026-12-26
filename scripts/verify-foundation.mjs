import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const readJson = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const failures = [];
const checks = [];
const check = (name, condition, detail = '') => {
  checks.push({ name, passed: Boolean(condition), detail });
  if (!condition) failures.push(name);
};

const [en, fa, rootPackage, webPackage, apiPackage, workerPackage, uiPackage] = await Promise.all([
  readJson('apps/web/messages/en.json'),
  readJson('apps/web/messages/fa.json'),
  readJson('package.json'),
  readJson('apps/web/package.json'),
  readJson('apps/api/package.json'),
  readJson('apps/worker/package.json'),
  readJson('packages/ui/package.json'),
]);

const flattenKeys = (value, prefix = '') => Object.entries(value).flatMap(([key, child]) => {
  const path = prefix ? `${prefix}.${key}` : key;
  return child && typeof child === 'object' && !Array.isArray(child)
    ? flattenKeys(child, path)
    : [path];
}).sort();

check('English/Persian translation key parity', JSON.stringify(flattenKeys(en)) === JSON.stringify(flattenKeys(fa)));
check('pnpm workspace manager pinned', rootPackage.packageManager === 'pnpm@10.32.1', rootPackage.packageManager);
check('web app package exists', webPackage.name === '@castaminofen/web');
check('API package exists', apiPackage.name === '@castaminofen/api');
check('worker package exists', workerPackage.name === '@castaminofen/worker');
check('Castaminofen shared UI package exports components', Boolean(uiPackage.exports?.['.']));
check('PWA service worker exists', await readFile(resolve(root, 'apps/web/public/sw.js'), 'utf8').then((v) => v.includes('fetch')).catch(() => false));
check('Docker Compose declares core services', await readFile(resolve(root, 'docker-compose.yml'), 'utf8').then((v) => ['postgres:', 'redis:', 'minio:'].every((name) => v.includes(name))).catch(() => false));

check('Castaminofen brand tokens are installed', await readFile(resolve(root, 'packages/ui/src/tokens.css'), 'utf8').then((v) => v.includes('--color-primary: #776CFE') && v.includes('--color-accent-green: #00EA99')));
check('Castaminofen logos and PWA assets exist', await Promise.all(['apps/web/public/brand/logo.png','apps/web/public/brand/mascot.png','apps/web/public/icon-192.png','apps/web/public/icon-512.png'].map((p) => readFile(resolve(root,p)).then(() => true).catch(() => false))).then((v) => v.every(Boolean)));
check('Phase 2 Prisma identity schema and migration exist', await Promise.all(['apps/api/prisma/schema.prisma','apps/api/prisma/migrations/20261210120000_identity_and_rbac/migration.sql'].map((p) => readFile(resolve(root,p)).then((v) => v.length > 1000).catch(() => false))).then((v) => v.every(Boolean)));
check('Authentication, RBAC and organization modules exist', await Promise.all(['apps/api/src/auth/auth.service.ts','apps/api/src/auth/auth.controller.ts','apps/api/src/common/guards/permissions.guard.ts','apps/api/src/organizations/organizations.service.ts'].map((p) => readFile(resolve(root,p)).then((v) => v.length > 1000).catch(() => false))).then((v) => v.every(Boolean)));
check('Bilingual auth routes exist', await Promise.all(['apps/web/src/app/[locale]/login/page.tsx','apps/web/src/app/[locale]/register/page.tsx','apps/web/src/lib/auth-api.ts'].map((p) => readFile(resolve(root,p)).then((v) => v.length > 100).catch(() => false))).then((v) => v.every(Boolean)));

for (const item of checks) {
  process.stdout.write(`${item.passed ? 'PASS' : 'FAIL'} ${item.name}${item.detail ? ` — ${item.detail}` : ''}\n`);
}
process.stdout.write(`\n${checks.length - failures.length}/${checks.length} foundation checks passed.\n`);
if (failures.length) process.exitCode = 1;
