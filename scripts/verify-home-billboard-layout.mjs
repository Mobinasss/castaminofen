import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const component = readFileSync(resolve(root, 'apps/web/src/components/home-podcast-billboard.tsx'), 'utf8');
const page = readFileSync(resolve(root, 'apps/web/src/app/[locale]/page.tsx'), 'utf8');
const css = readFileSync(resolve(root, 'apps/web/src/app/globals.css'), 'utf8');
const checks = [
  ['Ranking rail is a separate exported component', /export function HomePodcastRankingRail/.test(component)],
  ['Configurable ranking slot is rendered directly after the home hero', /slot="after-hero"[\s\S]*?pageKey="home"/.test(page) || /PageSectionSlot locale=\{loc\} pageKey="home" slot="after-hero"/.test(page)],
  ['Ranking is not nested inside the billboard component', !/<aside className="home-podcast-billboard__ranking"/.test(component)],
  ['Billboard play/pause control and slide counter are removed', !/home-podcast-billboard__pause|spotlightItems\.length\}.*activeIndex/.test(component)],
  ['Previous and next navigation controls remain accessible', /aria-label=\{isFa \? 'پادکست قبلی' : 'Previous podcast'\}/.test(component) && /aria-label=\{isFa \? 'پادکست بعدی' : 'Next podcast'\}/.test(component)],
  ['Navigation visibility follows pointer side and keyboard focus', /setHoveredSide\(event\.clientX/.test(component) && /:focus-visible/.test(css)],
  ['Ranking rail has horizontal scrolling and hidden scrollbars', /home-podcast-ranking__rail[\s\S]*?overflow-x:auto/.test(css) && /home-podcast-ranking__rail::-webkit-scrollbar/.test(css)],
  ['Floating note is placed in normal layout flow', /home-podcast-billboard__floating-note\{[\s\S]*?position:relative/.test(css)],
  ['Mobile-specific note sizing is present', /@media\(max-width:430px\)[\s\S]*?home-podcast-billboard__floating-note/.test(css)],
  ['Billboard body uses a single full-width column', /home-podcast-billboard__body\{grid-template-columns:minmax\(0,1fr\);\}/.test(css)],
  ['RTL and touch-device navigation styles are present', /home-podcast-ranking\[dir="rtl"\]/.test(css) && /@media\(hover:none\)/.test(css)]
];
let failed = 0;
for (const [label, passed] of checks) {
  process.stdout.write(`${passed ? 'PASS' : 'FAIL'}  ${label}\n`);
  if (!passed) failed += 1;
}
process.stdout.write(`\n${checks.length - failed}/${checks.length} checks passed.\n`);
if (failed) process.exitCode = 1;
