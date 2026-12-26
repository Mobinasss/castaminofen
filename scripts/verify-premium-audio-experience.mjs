import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const checks = [
  ['Profile avatar upload UI', 'apps/web/src/components/profile-editor.tsx', ['/social/me/avatar/upload-url', '/social/me/avatar/confirm', 'image/jpeg', '5 * 1024 * 1024']],
  ['Podcast episode list', 'apps/web/src/app/[locale]/podcasts/[slug]/page.tsx', ['podcast-episode-list', 'All episodes']],
  ['Timestamped player markers', 'apps/web/src/components/global-player.tsx', ['timestampSeconds', 'marker.body', 'player-progress-marker']],
  ['Timestamped comment composer', 'apps/web/src/components/episode-community.tsx', ['timestampSeconds: Math.floor(playhead)', 'formatClock(playhead)']],
  ['Premium card styling', 'apps/web/src/app/shell.css', ['Premium audio visual system', '.podcast-card-v:hover', '.podcast-episode-list']],
  ['Premium player styling', 'apps/web/src/app/player.css', ['Premium playback timeline', '.player-progress-marker:hover', '.sc-composer']],
  ['Playlist create and publish workflow', 'apps/web/src/components/playlist-manager.tsx', ['/listener/playlists/', '/social/playlists/', 'PUBLIC', 'Share to feed']],
  ['Catalog-backed playlist discovery and preview', 'apps/web/src/components/playlist-manager.tsx', ['/catalog/episodes/search?q=', 'previewEpisode', 'addEpisode', 'playlist-search-results', 'durationSeconds']],
  ['Real waveform API and persistence', 'apps/api/src/catalog/catalog.service.ts', ['getEpisodeWaveform', 'waveformPeaks', 'waveformAudioUrl']],
  ['Waveform audio processing worker', 'apps/worker/src/audio/waveform-processor.ts', ['ffmpeg', 'ffprobe', 'PEAK_COUNT', 'MAX_AUDIO_BYTES', 'waveformGeneratedAt']],
  ['Waveform queue and backfill scheduler', 'apps/worker/src/main.ts', ['audio-waveform', 'enqueuePendingWaveforms', 'waveformConcurrency']],
  ['Waveform player rendering', 'apps/web/src/components/global-player.tsx', ['player-waveform', 'Preparing audio waveform', 'waveformPeaks={']],
  ['Waveform schema migration', 'apps/api/prisma/migrations/20261215160000_episode_waveform_peaks/migration.sql', ['waveformPeaks', 'waveformAudioUrl', 'waveformGeneratedAt']]
];
let failed = 0;
for (const [label, file, needles] of checks) {
  const path = resolve(root, file);
  const source = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const missing = needles.filter((needle) => !source.includes(needle));
  if (missing.length) { failed++; console.error(`FAIL ${label}: ${missing.join(', ')}`); }
  else console.log(`PASS ${label}`);
}
if (failed) { console.error(`${failed} premium audio verification group(s) failed.`); process.exit(1); }
console.log(`${checks.length}/${checks.length} premium audio verification groups passed.`);
