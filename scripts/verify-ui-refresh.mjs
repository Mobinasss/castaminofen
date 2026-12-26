import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const checks = [
  ['Shared category chips component has hidden scrollbar and directional controls', () => {
    const component = read('apps/web/src/components/category-chips.tsx');
    const css = read('apps/web/src/app/globals.css');
    assert.match(component, /category-chips-arrow--start/);
    assert.match(component, /category-chips-arrow--end/);
    assert.match(css, /\.category-chips-shell \.category-chips::-webkit-scrollbar\{display:none/);
    assert.match(css, /scrollbar-width:none/);
  }],
  ['Category chips are shared by home, explore, podcast detail and social discovery', () => {
    for (const path of ['apps/web/src/app/[locale]/page.tsx', 'apps/web/src/app/[locale]/explore/page.tsx', 'apps/web/src/app/[locale]/podcasts/[slug]/page.tsx', 'apps/web/src/components/social-discovery.tsx']) {
      assert.match(read(path), /CategoryChips/);
    }
  }],
  ['Home hero uses featured/popular podcast data and interactive slide controls', () => {
    const page = read('apps/web/src/app/[locale]/page.tsx');
    const hero = read('apps/web/src/components/home-featured-hero.tsx');
    assert.match(page, /catalog\/podcasts\/popular\?limit=8/);
    assert.match(hero, /prefers-reduced-motion/);
    assert.match(hero, /setInterval/);
    assert.match(hero, /element\.animate/);
  }],
  ['Profile lists route users with or without a public handle', () => {
    const social = read('apps/web/src/components/profile-social.tsx');
    const page = read('apps/web/src/app/[locale]/profiles/id/[userId]/page.tsx');
    const service = read('apps/api/src/social/social.service.ts');
    const controller = read('apps/api/src/social/social.controller.ts');
    assert.match(social, /profiles\/id\/\$\{encodeURIComponent\(person\.id\)\}/);
    assert.match(page, /profiles\/by-id/);
    assert.match(service, /publicProfileById/);
    assert.match(controller, /@Get\('by-id\/:userId'\)/);
  }],
  ['Profile ID endpoint has unit coverage for public and private profiles', () => {
    const spec = read('apps/api/src/social/social.service.spec.ts');
    assert.match(spec, /resolves a public profile by user ID/);
    assert.match(spec, /does not expose private profiles through ID-based profile lookup/);
  }]
];

let passed = 0;
for (const [name, run] of checks) {
  try { run(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
  catch (error) { process.stderr.write(`FAIL ${name}: ${error.message}\n`); }
}
process.stdout.write(`\n${passed}/${checks.length} UI refresh checks passed.\n`);
if (passed !== checks.length) process.exitCode = 1;
