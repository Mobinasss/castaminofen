const DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;
const AUDIO_CACHE = 'castaminofen-audio-v1';
const OFFLINE_INDEX = 'castaminofen.offlineEpisodes';

export type OfflineEpisode = {
  id: string;
  title: string;
  podcastTitle: string;
  podcastSlug: string;
  audioUrl: string;
  artworkUrl?: string | null;
  author?: string | null;
  creatorName?: string | null;
  durationSeconds?: number | null;
  savedAt: string;
};

function readIndex(): OfflineEpisode[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const value = JSON.parse(localStorage.getItem(OFFLINE_INDEX) ?? '[]') as unknown;
    return Array.isArray(value) ? value.filter((item): item is OfflineEpisode => Boolean(item && typeof item === 'object' && typeof (item as OfflineEpisode).id === 'string' && typeof (item as OfflineEpisode).audioUrl === 'string')) : [];
  } catch { return []; }
}

export type OfflineDownloadProgress = { loaded: number; total: number | null; percent: number | null };

export async function downloadEpisodeOffline(episode: Omit<OfflineEpisode, 'savedAt'>, onProgress?: (progress: OfflineDownloadProgress) => void): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('Offline downloads require an installed PWA-capable browser.');
  }
  if (process.env.NODE_ENV !== 'production') throw new Error('Offline downloads are available in the production PWA build.');
  const registration = await navigator.serviceWorker.ready;
  const worker = registration.active ?? navigator.serviceWorker.controller;
  if (!worker) throw new Error('Offline service worker is not active. Reload the app and try again.');

  await new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error('Offline download timed out.'));
    }, DOWNLOAD_TIMEOUT_MS);
    channel.port1.onmessage = (event: MessageEvent<{ ok?: boolean; error?: string; loaded?: number; total?: number | null; percent?: number | null }>) => {
      if (event.data?.ok === undefined && !event.data?.error) { onProgress?.({ loaded: event.data.loaded ?? 0, total: event.data.total ?? null, percent: event.data.percent ?? null }); return; }
      window.clearTimeout(timeout);
      channel.port1.close();
      if (event.data?.ok) { onProgress?.({ loaded: event.data.loaded ?? 0, total: event.data.total ?? null, percent: 100 }); resolve(); }
      else reject(new Error(event.data?.error || 'Unable to save this episode offline.'));
    };
    worker.postMessage({ type: 'CACHE_AUDIO', url: episode.audioUrl }, [channel.port2]);
  });

  const saved: OfflineEpisode = { ...episode, savedAt: new Date().toISOString() };
  const next = [saved, ...readIndex().filter((item) => item.id !== episode.id)];
  localStorage.setItem(OFFLINE_INDEX, JSON.stringify(next));
  window.dispatchEvent(new Event('castaminofen:offline-updated'));
}

export async function isEpisodeAvailableOffline(url: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(AUDIO_CACHE);
  return Boolean(await cache.match(url));
}

export function listOfflineEpisodes(): OfflineEpisode[] { return readIndex(); }

export async function removeOfflineEpisode(id: string, url: string): Promise<void> {
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(AUDIO_CACHE);
    await cache.delete(url);
  }
  const next = readIndex().filter((item) => item.id !== id);
  if (typeof localStorage !== 'undefined') localStorage.setItem(OFFLINE_INDEX, JSON.stringify(next));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('castaminofen:offline-updated'));
}
