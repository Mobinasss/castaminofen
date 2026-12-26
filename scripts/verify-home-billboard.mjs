import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');
const checks = [
  ['public home Hero API route', read('apps/api/src/catalog/catalog.controller.ts').includes("@Get('home-hero')")],
  ['PlatformSetting-backed home Hero config', read('apps/api/src/catalog/catalog.service.ts').includes("key: 'ui.homeHero'")],
  ['real 30-day listening aggregation', read('apps/api/src/catalog/catalog.service.ts').includes('FROM "listening_history" AS lh') && read('apps/api/src/catalog/catalog.service.ts').includes('SUM(lh."listenedSeconds") DESC')],
  ['public-only podcast filter', read('apps/api/src/catalog/catalog.service.ts').includes("visibility: 'PUBLIC'") && read('apps/api/src/catalog/catalog.service.ts').includes("status: 'PUBLISHED'")],
  ['separate sponsored podcast configuration', read('apps/api/src/catalog/catalog.service.ts').includes('featuredPodcastIds') && read('apps/web/src/components/home-podcast-billboard.tsx').includes('sponsoredLabel')],
  ['admin-only podcast options endpoint', read('apps/api/src/admin/admin.controller.ts').includes("@Get('podcasts/options') @RequireAdminRoles('SUPER_ADMIN')")],
  ['billboard and classic mode selector', read('apps/web/src/components/admin-console.tsx').includes("mode: 'billboard' | 'classic'") && read('apps/web/src/components/admin-console.tsx').includes("value.mode === 'classic'")],
  ['10-item organic ranking cap', read('apps/web/src/components/home-podcast-billboard.tsx').includes('.slice(0, 10)')],
  ['mobile and desktop billboard layouts', read('apps/web/src/app/globals.css').includes('@media(max-width:760px)') && read('apps/web/src/app/globals.css').includes('.home-podcast-billboard__body')],
  ['Persian and English admin translations', ['fa', 'en'].every((locale) => read(`apps/web/messages/${locale}.json`).includes('homeHeroSettingsTitle'))],
  ['focused API tests', read('apps/api/src/catalog/catalog.service.spec.ts').includes('ranks home billboard podcasts by actual listening time')]
];

let failed = false;
for (const [label, passed] of checks) {
  process.stdout.write(`${passed ? 'PASS' : 'FAIL'} ${label}\n`);
  if (!passed) failed = true;
}
process.stdout.write(`\n${checks.filter(([, passed]) => passed).length}/${checks.length} checks passed.\n`);
process.exit(failed ? 1 : 0);
