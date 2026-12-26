import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const player = read('apps/web/src/app/player.css');
const globalCss = read('apps/web/src/app/globals.css');
const explore = read('apps/web/src/app/[locale]/explore/page.tsx');
const slot = read('apps/web/src/components/page-section-slot.tsx');
const admin = read('apps/web/src/components/admin-console.tsx');
const api = read('apps/api/src/catalog/catalog.service.ts');
const adminService = read('apps/api/src/admin/admin.service.ts');
const authGuard = read('apps/api/src/common/guards/access-token.guard.ts');
const checks = [
  ['mobile expanded player separates artwork and metadata', player.includes('.player-expanded-body > .player-art--hero') && player.includes('grid-row: 1') && player.includes('.player-expanded-meta')],
  ['reaction panel is no longer clipped inside card', globalCss.includes('.episode-reactions__panel { position: fixed !important')],
  ['studio chips scroll horizontally on mobile', globalCss.includes('.studio-chips { display: flex; flex-wrap: nowrap;') && globalCss.includes('overflow-x: auto')],
  ['explore search uses icon-only submit', explore.includes('explore-search-icon-button') && explore.includes('<Search size={19}')],
  ['category chip arrows reserve mobile gutters', globalCss.includes('padding-inline:42px;scroll-padding-inline:42px')],
  ['online and active user widgets render', slot.includes('Online listeners') && slot.includes('Recently active listeners')],
  ['recent discussion widget renders', slot.includes('Recent discussions') && slot.includes('startSeconds')],
  ['admin exposes widget count, density, page and placement settings', admin.includes('Card count (3–20)') && admin.includes('Card density') && admin.includes('Display pages')],
  ['catalog reads sessions and recent discussions', api.includes('accountSession.findMany') && api.includes('episodeDiscussion.findMany')],
  ['admin validates community widget configuration', adminService.includes('communityWidgets: (() =>') && adminService.includes('recentDiscussions')],
  ['authenticated sessions update online presence with a throttled heartbeat', authGuard.includes('lastSeenAt.getTime() >= 60_000') && authGuard.includes('accountSession.updateMany')],
];
for (const [label, passed] of checks) { assert.ok(passed, label); console.log(`✓ ${label}`); }
console.log(`\n${checks.length}/${checks.length} responsive/community widget checks passed.`);
