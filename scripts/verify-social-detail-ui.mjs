import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const episode = read('../apps/web/src/app/[locale]/episodes/[id]/page.tsx');
const podcast = read('../apps/web/src/app/[locale]/podcasts/[slug]/page.tsx');
const actions = read('../apps/web/src/components/listener-actions.tsx');
const reactions = read('../apps/web/src/components/episode-reactions.tsx');
const composer = read('../apps/web/src/components/community-feed.tsx');
const discovery = read('../apps/web/src/components/social-discovery.tsx');
const description = read('../apps/web/src/components/expandable-description.tsx');
const globalCss = read('../apps/web/src/app/globals.css');
const playerCss = read('../apps/web/src/app/player.css');
const fa = JSON.parse(read('../apps/web/messages/fa.json'));
const en = JSON.parse(read('../apps/web/messages/en.json'));
const checks = [
  ['Explore listener community has a dedicated editorial discovery layout', /social-discovery-hero/.test(discovery) && /social-discovery-stats/.test(discovery) && /social-discovery-search/.test(discovery)],
  ['recommended podcasts show cover art and metadata', /social-discovery-podcast-card__art/.test(discovery) && /podcast\.coverImageUrl/.test(discovery)],
  ['community composer uses an icon-based optional episode attachment', /attachmentOpen/.test(composer) && /<Paperclip/.test(composer) && /social-composer-attachment-panel/.test(composer)],
  ['timestamp input is available only after choosing an episode', /selectedEpisode && attachmentOpen/.test(composer) && /social-episode-timestamp/.test(composer)],
  ['timestamp is checked against the selected episode duration', /selectedEpisode\.durationSeconds/.test(composer) && /outside this episode/.test(composer)],
  ['podcast and episode descriptions use the shared expandable component', /ExpandableDescription/.test(podcast) && /ExpandableDescription/.test(episode)],
  ['description is clamped with a fade and expands by button', /max-height:\s*2\.78em/.test(globalCss) && /expandable-description__toggle/.test(globalCss) && /aria-expanded=\{expanded\}/.test(description) && /scrollHeight > node.clientHeight/.test(description)],
  ['episode actions are ordered share, favorite, play, reactions', /ShareEpisodeButton[\s\S]*?EpisodeFavoriteButton[\s\S]*?EpisodePlayButton[\s\S]*?EpisodeReactions/.test(episode)],
  ['episode play control loads and toggles the global player', /export function EpisodePlayButton/.test(actions) && /loadTrack\(payload,\{autoplay:true\}\)/.test(actions) && /getState\(\)\.toggle\(\)/.test(actions)],
  ['reaction picker opens from an icon trigger', /episode-reactions__trigger/.test(reactions) && /aria-expanded=\{open\}/.test(reactions) && /episode-reactions__panel/.test(reactions)],
  ['episode now-playing block is removed from the episode page', !/episode-nowplaying|TrackedAudioPlayer/.test(episode) && !/\.episode-nowplaying\s*\{/.test(playerCss)],
  ['both locales remain valid JSON', Boolean(fa.communityFeed && en.communityFeed && fa.episodeReactions && en.episodeReactions)],
];
const failed = checks.filter(([, passed]) => !passed);
for (const [label, passed] of checks) console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
if (failed.length) process.exitCode = 1;
else console.log(`Social/detail UI verification passed (${checks.length} checks).`);
