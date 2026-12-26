import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const checks = [
  ['Creator Studio route exists', 'apps/web/src/app/[locale]/studio/page.tsx'],
  ['Creator Studio UI exists', 'apps/web/src/components/creator-studio.tsx'],
  ['Creator Studio service tests exist', 'apps/api/src/catalog/catalog.service.spec.ts'],
  ['Creator Studio API controller exists', 'apps/api/src/catalog/catalog.controller.ts'],
  ['Creator Studio API module registered', 'apps/api/src/catalog/catalog.module.ts'],
  ['Studio analytics service exists', 'apps/api/src/catalog/catalog.service.ts'],
  ['Phase 5 API documentation exists', 'docs/api/phase-5-creator-studio.md'],
  ['Phase 5 architecture documentation exists', 'docs/architecture/phase-5-creator-studio.md'],
  ['Phase 5 delivery report exists', 'docs/release/phase-5-delivery-report.md'],
  ['Catalog troubleshooting guide exists', 'docs/setup/catalog-troubleshooting.md'],
];
let failed = 0;
for (const [label, file] of checks) {
  const ok = existsSync(resolve(root, file));
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${label}\n`);
  if (!ok) failed++;
}
const controller = readFileSync(resolve(root, 'apps/api/src/catalog/catalog.controller.ts'), 'utf8');
const service = readFileSync(resolve(root, 'apps/api/src/catalog/catalog.service.ts'), 'utf8');
const guard = readFileSync(resolve(root, 'apps/api/src/common/guards/permissions.guard.ts'), 'utf8');
const web = readFileSync(resolve(root, 'apps/web/src/components/creator-studio.tsx'), 'utf8');
const home = readFileSync(resolve(root, 'apps/web/src/app/[locale]/page.tsx'), 'utf8');
const assertions = [
  ['Studio endpoints are permission protected', controller.includes("@RequirePermissions('analytics.read')") && controller.includes("@RequirePermissions('podcast.read')") && controller.includes("@RequirePermissions('podcast.update')")],
  ['Analytics are based on persisted listening history', service.includes('listeningHistory.aggregate') && service.includes('listeningHistory.groupBy')],
  ['Episode publishing requires an audio URL', service.includes('An audio URL is required before publishing an episode')],
  ['Permission guard explicitly resolves organization and permission scope', guard.includes('creatorOrganization.findFirst') && guard.includes('rolePermission.findMany') && guard.includes('permission.findMany')],
  ['Creator Studio calls authenticated organization APIs', web.includes('authenticatedRequest') && web.includes('/studio/overview') && web.includes('/studio/episodes')],
  ['Home page falls back to latest public podcasts when no editorial picks exist', home.includes('/catalog/podcasts?limit=12') && home.includes('featured.length ? featured : (allPodcasts.items ?? [])')],
];
for (const [label, ok] of assertions) {
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${label}\n`);
  if (!ok) failed++;
}
process.stdout.write(`\n${checks.length + assertions.length - failed}/${checks.length + assertions.length} checks passed.\n`);
if (failed) process.exitCode = 1;
