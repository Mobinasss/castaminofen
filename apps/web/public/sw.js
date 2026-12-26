const SHELL_CACHE = 'castaminofen-shell-v3';
const PAGE_CACHE = 'castaminofen-pages-v1';
const STATIC_CACHE = 'castaminofen-static-v1';
const AUDIO_CACHE = 'castaminofen-audio-v1';
const OFFLINE_URL = '/offline.html';
const OFFLINE_ASSETS = [OFFLINE_URL, '/brand/mascot.png', '/icon-192.png', '/icon-512.png'];
const MAX_AUDIO_BYTES = 250 * 1024 * 1024;
const urlIsSameOrigin = (value) => { try { return new URL(value).origin === self.location.origin; } catch { return false; } };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(OFFLINE_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('castaminofen-shell-') && key !== SHELL_CACHE).map((key) => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  const port = event.ports?.[0];
  const data = event.data;
  if (!port || data?.type !== 'CACHE_AUDIO' || typeof data.url !== 'string') return;
  event.waitUntil((async () => {
    try {
      const url = new URL(data.url);
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid audio URL.');
      let response;
      try { response = await fetch(url.toString(), { mode: 'cors', credentials: 'omit', cache: 'no-store' }); }
      catch { throw new Error('This audio host does not allow cross-origin downloads. Enable CORS on the audio host to use offline listening.'); }
      if (response.status !== 200) throw new Error(`Audio server must return a complete file (HTTP ${response.status}).`);
      const length = Number(response.headers.get('content-length') || 0);
      if (length > MAX_AUDIO_BYTES) throw new Error('Episode exceeds the 250 MB offline download limit.');
      let blob;
      const total = length || null;
      if (response.body) {
        const reader = response.body.getReader();
        const chunks = [];
        let loaded = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          loaded += value.byteLength;
          if (loaded > MAX_AUDIO_BYTES) { await reader.cancel(); throw new Error('Episode exceeds the 250 MB offline download limit.'); }
          port.postMessage({ loaded, total, percent: total ? Math.min(99, Math.round(loaded / total * 100)) : null });
        }
        blob = new Blob(chunks, { type: response.headers.get('content-type') || 'audio/mpeg' });
      } else {
        blob = await response.blob();
        port.postMessage({ loaded: blob.size, total: total || blob.size, percent: 99 });
      }
      if (blob.size > MAX_AUDIO_BYTES) throw new Error('Episode exceeds the 250 MB offline download limit.');
      const headers = new Headers(response.headers);
      headers.delete('content-encoding');
      headers.delete('content-length');
      headers.delete('transfer-encoding');
      headers.set('content-length', String(blob.size));
      const cachedResponse = new Response(blob, { status: response.status, statusText: response.statusText, headers });
      const cache = await caches.open(AUDIO_CACHE);
      await cache.put(url.toString(), cachedResponse);
      port.postMessage({ ok: true, loaded: blob.size, total: blob.size });
    } catch (error) {
      port.postMessage({ ok: false, error: error instanceof Error ? error.message : 'Offline download failed.' });
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.destination === 'audio') {
    event.respondWith((async () => {
      const cache = await caches.open(AUDIO_CACHE);
      const cached = await cache.match(request.url);
      if (cached) return cached;
      return fetch(request);
    })());
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const url = new URL(request.url);
      // Never persist authentication, administration, or API responses in the page cache.
      const privateRoute = /\/(?:login|register|admin|logout)(?:\/|$)/.test(url.pathname);
      const cache = await caches.open(PAGE_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok && !privateRoute && response.type !== 'opaque') {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        if (!privateRoute) {
          const exact = await cache.match(request);
          if (exact) return exact;
          const localePath = url.pathname.replace(/\/$/, '');
          const candidates = await cache.keys();
          const samePath = candidates.find((item) => new URL(item.url).pathname.replace(/\/$/, '') === localePath);
          if (samePath) return (await cache.match(samePath)) || (await caches.match(OFFLINE_URL)) || Response.error();
        }
        return (await caches.match(OFFLINE_URL)) || Response.error();
      }
    })());
    return;
  }
  if (urlIsSameOrigin(request.url) && ['style', 'script', 'image', 'font'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
  }
});
