import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const community = read('../apps/web/src/components/episode-community.tsx');
const hero = read('../apps/web/src/components/discovery-hero.tsx');
const admin = read('../apps/api/src/admin/admin.service.ts');
const css = read('../apps/web/src/app/globals.css');
const checks = [
  ['Episode community exposes exactly two tab controls', (community.match(/role="tab"/g) ?? []).length === 2],
  ['Comments and discussions are separate tab panels', community.includes('episode-community-comments-panel') && community.includes('episode-community-discussions-panel')],
  ['Tab selection is state-driven and starts on comments', /useState<'comments' \| 'discussions'>\('comments'\)/.test(community) && /activeTab === 'comments'/.test(community)],
  ['Tabs expose accessible selection and panel relationships', /aria-selected=\{activeTab === 'comments'\}/.test(community) && /aria-controls="episode-community-discussions-panel"/.test(community) && /role="tabpanel"/.test(community)],
  ['Arrow keys move focus between the two tabs', /ArrowLeft[\s\S]*episode-community-discussions-tab/.test(community) && /ArrowRight[\s\S]*episode-community-comments-tab/.test(community)],
  ['Both tabs display their loaded item counts', /episode-community-tab-count">\{comments\.length\}/.test(community) && /episode-community-tab-count">\{discussions\.length\}/.test(community)],
  ['ChevronRight is imported where it is rendered', /import \{[^}]*ChevronRight[^}]*\} from 'lucide-react'/.test(hero) && /<ChevronRight/.test(hero)],
  ['Setting key validation accepts camelCase while retaining a strict allowlist pattern', /\^\[a-z\]\[a-zA-Z0-9_\.\-\]\{1,119\}\$/.test(admin)],
  ['Episode community tabs have responsive and reduced-motion styles', /\.episode-community-tabs/.test(css) && /@media\(max-width:520px\)/.test(css) && /prefers-reduced-motion:reduce/.test(css)],
];

const failed = checks.filter(([, passed]) => !passed);
for (const [label, passed] of checks) console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
if (failed.length) process.exitCode = 1;
else console.log(`Episode community tab verification passed (${checks.length} checks).`);
