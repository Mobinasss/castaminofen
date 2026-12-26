import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const checks = [
 ['Prisma schema: platform settings', 'apps/api/prisma/schema.prisma', ['model PlatformSetting', 'platform_settings']],
 ['Migration: global admin roles and settings', 'apps/api/prisma/migrations/20261210200000_phase7_admin/migration.sql', ["'PLATFORM_ADMIN'", "'MODERATOR'", 'CREATE TABLE "platform_settings"']],
 ['Admin API: role guard', 'apps/api/src/common/guards/admin-roles.guard.ts', ['scope: \'GLOBAL\'', 'Platform administrator access required']],
 ['Admin API: routes and role separation', 'apps/api/src/admin/admin.controller.ts', ["@Controller('admin')", "@Get('overview')", "@Patch('users/:id/status')", "@Patch('reports/:id')", "@Get('audit-logs')"]],
 ['Admin API: audited operations', 'apps/api/src/admin/admin.service.ts', ['admin.user_suspended', 'admin.podcast_moderated', 'admin.report_updated', 'admin.setting_updated']],
 ['Admin API wired', 'apps/api/src/modules/app.module.ts', ['AdminModule']],
 ['Admin UI route', 'apps/web/src/app/[locale]/admin/page.tsx', ['AdminConsole']],
 ['Admin UI features', 'apps/web/src/components/admin-console.tsx', ['/admin/overview', '/admin/users', '/admin/podcasts', '/admin/episodes', '/admin/reports', '/admin/audit-logs']],
 ['Architecture and API docs', 'docs/architecture/phase-7-admin.md', ['Initial role assignment', 'API routes']],
 ['API reference', 'docs/api/phase-7-admin.md', ['SUPER_ADMIN', 'MODERATOR']]
];
let failed=0;
for(const [name,file,needles] of checks){const path=resolve(root,file);const content=existsSync(path)?readFileSync(path,'utf8'):'';const missing=needles.filter(x=>!content.includes(x));if(missing.length){failed++;console.error(`FAIL ${name}: ${missing.join(', ')}`)}else console.log(`PASS ${name}`)}
const pkg=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));
if(pkg.scripts?.['phase7:verify']!=='node scripts/verify-phase7.mjs'){failed++;console.error('FAIL root package script')}else console.log('PASS root package script');
console.log(`\nPhase 7 static checks: ${checks.length+1-failed}/${checks.length+1}`);if(failed)process.exitCode=1;
