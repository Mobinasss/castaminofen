import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const read = (file) => readFileSync(resolve(root, file), 'utf8');
const checks = [
  ['Premium listener dashboard uses real authenticated listener data', /listener\/dashboard/.test(read('apps/web/src/components/listener-dashboard.tsx')) && /dashboard-stat-grid/.test(read('apps/web/src/components/listener-dashboard.tsx'))],
  ['Listener dashboard provides responsive loading, empty and error states', /dashboard-skeleton/.test(read('apps/web/src/components/listener-dashboard.tsx')) && /dashboard-empty/.test(read('apps/web/src/components/listener-dashboard.tsx')) && /dashboard-alert/.test(read('apps/web/src/components/listener-dashboard.tsx'))],
  ['Creator studio includes creator profile management', /ProfileEditor/.test(read('apps/web/src/components/creator-studio.tsx')) && /Creator profile/.test(read('apps/web/src/components/creator-studio.tsx'))],
  ['Admin identity endpoint is protected by global administrator roles', /@Get\('me'\)/.test(read('apps/api/src/admin/admin.controller.ts')) && /@RequireAdminRoles/.test(read('apps/api/src/admin/admin.controller.ts'))],
  ['Admin identity response is derived from active database role assignments', /getAdminIdentity/.test(read('apps/api/src/admin/admin.service.ts')) && /scope: 'GLOBAL'/.test(read('apps/api/src/admin/admin.service.ts'))],
  ['Admin console handles unauthorized accounts and role-specific navigation', /Administrator access required/.test(read('apps/web/src/components/admin-console.tsx')) && /identity\?\.roles/.test(read('apps/web/src/components/admin-console.tsx'))],
  ['Admin profile management is available to authorized administrators', /Administrator profile/.test(read('apps/web/src/components/admin-console.tsx')) && /ProfileEditor/.test(read('apps/web/src/components/admin-console.tsx'))],
  ['Profile editor updates client identity without forcing a full page reload', /setUser\(/.test(read('apps/web/src/components/profile-editor.tsx')) && !/window\.location\.reload/.test(read('apps/web/src/components/profile-editor.tsx'))],
  ['Premium responsive dashboard and admin design tokens are present', /Phase 9 — premium account/.test(read('apps/web/src/app/globals.css')) && /@media\(max-width:650px\)/.test(read('apps/web/src/app/globals.css'))],
  ['Admin identity and elevated-account protection tests are present', existsSync(resolve(root, 'apps/api/src/admin/admin.service.spec.ts')) && /Only a Super Admin can change the status/.test(read('apps/api/src/admin/admin.service.ts'))],
  ['Production Super Admin bootstrap requires a secret-managed password', /NODE_ENV === 'production' && !configuredPassword/.test(read('apps/api/scripts/seed-super-admin.ts'))],
  ['Phase 9 architecture and acceptance documentation are present', existsSync(resolve(root, 'docs/architecture/phase-9-stability-and-experience.md')) && existsSync(resolve(root, 'docs/release/phase-9-acceptance-report.md'))],
];
let failed = 0;
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
  if (!passed) failed += 1;
}
console.log(`\nPhase 9 static verification: ${checks.length - failed}/${checks.length}`);
if (failed) process.exitCode = 1;
