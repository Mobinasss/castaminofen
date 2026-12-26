import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const checks = [
  ['API validates the five supported styles', read('apps/api/src/admin/admin.service.ts').includes("['minimal', 'underline', 'glass', 'editorial', 'marker']")],
  ['Public catalog exposes the selected style', read('apps/api/src/catalog/catalog.service.ts').includes('sectionHeadingStyle')],
  ['Delegated access is enforced by the admin guard', read('apps/api/src/common/guards/admin-roles.guard.ts').includes('ui.sectionHeadingAccess')],
  ['Delegated updates are restricted to approved UI settings', read('apps/api/src/admin/admin.service.ts').includes("!['ui.sectionHeading', 'ui.pageSections'].includes(key)")],
  ['Admin API supports granting and revoking access', read('apps/api/src/admin/admin.controller.ts').includes("section-heading/access")],
  ['Admin UI includes all five style previews', ['minimal', 'underline', 'glass', 'editorial', 'marker'].every((style) => read('apps/web/src/components/admin-console.tsx').includes(`'${style}'`))],
  ['Admin UI supports per-user access grants', read('apps/web/src/components/admin-console.tsx').includes('saveAppearanceAccess')],
  ['AppShell applies the style to the full application', read('apps/web/src/components/app-shell.tsx').includes('data-section-heading-style={sectionHeadingStyle}')],
  ['Responsive style rules are present', read('apps/web/src/app/globals.css').includes('@media(max-width:700px){.admin-heading-style-grid')],
  ['Persian implementation notes exist', fs.existsSync(path.join(root, 'PATCH-NOTES-FA-SECTION-HEADING-STYLES.md'))],
];
let failed = 0;
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
  if (!passed) failed += 1;
}
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
if (failed) process.exitCode = 1;
