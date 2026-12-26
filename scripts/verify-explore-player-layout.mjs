import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const discovery = read('../apps/web/src/components/discovery-hero.tsx');
const player = read('../apps/web/src/components/global-player.tsx');
const globalCss = read('../apps/web/src/app/globals.css');
const playerCss = read('../apps/web/src/app/player.css');
const fa = JSON.parse(read('../apps/web/messages/fa.json'));
const en = JSON.parse(read('../apps/web/messages/en.json'));

const checks = [
  ['cover links to podcast page', /className="discovery-hero__art" href=\{`\/\$\{locale\}\/podcasts\/\$\{item\.slug\}`\}/.test(discovery)],
  ['podcast title links to podcast page', /<h2><Link href=\{`\/\$\{locale\}\/podcasts\/\$\{item\.slug\}`\}>\{item\.title\}<\/Link><\/h2>/.test(discovery)],
  ['old explore podcast CTA removed', !/className="listener-action"[^>]*explorePodcast/.test(discovery)],
  ['description expands on demand', /descriptionExpanded\?\s*' is-expanded'/.test(discovery) && /setDescriptionExpanded\(value=>!value\)/.test(discovery)],
  ['description read-more labels exist in Persian and English', Boolean(fa.discoveryHero.showMore && fa.discoveryHero.showLess && en.discoveryHero.showMore && en.discoveryHero.showLess)],
  ['description uses 1.5-line clamp and fade', /max-height:\s*2\.7em/.test(globalCss) && /mask-image:\s*linear-gradient/.test(globalCss)],
  ['mini-player surface opens expanded player', /className=\{`mini-player[\s\S]*?onClick=\{\(\) => usePlayerStore\.getState\(\)\.setExpanded\(true\)\}/.test(player)],
  ['mini-player transport actions stop propagation', /mini-player-next[\s\S]*?event\.stopPropagation\(\)/.test(player) && /player-play--mini[\s\S]*?event\.stopPropagation\(\)/.test(player)],
  ['expanded player is viewport-sized on desktop', /\.player-expanded\s*\{[\s\S]*?inset:\s*0 !important/.test(playerCss) && /height:\s*100dvh/.test(playerCss)],
  ['mobile expanded actions wrap and remain visible', /\.player-expanded-actions\s*\{[\s\S]*?flex-wrap:\s*wrap !important/.test(playerCss) && /@media \(max-width: 767px\)[\s\S]*?overflow: visible !important/.test(playerCss)],
];

const failed = checks.filter(([, passed]) => !passed);
for (const [label, passed] of checks) console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
if (failed.length) process.exitCode = 1;
else console.log(`Explore/player layout verification passed (${checks.length} checks).`);
