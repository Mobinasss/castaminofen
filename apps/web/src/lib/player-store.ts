'use client';

import { create } from 'zustand';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { isEpisodeAvailableOffline } from '@/lib/offline-audio';
import { resolveNextIndex, resolvePrevIndex, shuffleKeepingCurrent, type RepeatMode } from '@/lib/player-queue';
import { getContinuousListenDelta, getResumePosition } from '@/lib/player-progress';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';

export type PlayerTrack = {
  id: string;
  title: string;
  podcastTitle: string;
  podcastSlug: string;
  author?: string | null | undefined;
  creatorName?: string | null | undefined;
  artworkUrl?: string | null | undefined;
  audioUrl: string;
  durationSeconds?: number | null | undefined;
};

type PlayerState = {
  track: PlayerTrack | null;
  queue: PlayerTrack[];
  queueIndex: number;
  status: PlayerStatus;
  currentTime: number;
  duration: number;
  buffered: number;
  error: string | null;
  expanded: boolean;
  dismissed: boolean;
  queueOpen: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  playbackRate: number;
  volume: number;
  muted: boolean;
  sleepUntil: number | null;
  sleepAtEnd: boolean;
  commentsOpen: boolean;
};

type PlayerActions = {
  play: () => Promise<void>;
  pause: () => void;
  toggle: () => Promise<void>;
  seek: (seconds: number) => void;
  skip: (delta: number) => void;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  loadTrack: (track: PlayerTrack, options?: { autoplay?: boolean; queue?: PlayerTrack[]; startAtSeconds?: number }) => Promise<void>;
  playById: (episodeId: string, hint?: Partial<PlayerTrack>) => Promise<void>;
  syncCurrentProgress: () => Promise<void>;
  setExpanded: (expanded: boolean) => void;
  dismiss: () => void;
  setRepeat: (repeat: RepeatMode) => void;
  toggleShuffle: () => void;
  cycleRate: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setSleepMinutes: (minutes: number | null) => void;
  setSleepAtEnd: (enabled: boolean) => void;
  addToQueue: (track: PlayerTrack, playNext?: boolean) => void;
  enqueueById: (episodeId: string, hint?: Partial<PlayerTrack>, playNext?: boolean) => Promise<void>;
  removeQueueItem: (index: number) => void;
  moveQueueItem: (from: number, to: number) => void;
  clearQueue: () => void;
  setQueueOpen: (open: boolean) => void;
  setCommentsOpen: (open: boolean) => void;
  playQueueIndex: (index: number) => Promise<void>;
};

let audio: HTMLAudioElement | null = null;
let engineBound = false;
let loadGeneration = 0;
let episodeLookupGeneration = 0;
let pendingResume: { generation: number; episodeId: string; seconds: number } | null = null;
const lastSavedPosition = new Map<string, number>();
const pendingListenedSeconds = new Map<string, number>();
const lastObservedTime = new Map<string, number>();
const progressSaves = new Map<string, Promise<void>>();
let sleepTimer: ReturnType<typeof setTimeout> | null = null;
const originalQueue = new Map<string, PlayerTrack[]>();

function getAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!audio) {
    audio = new Audio();
    audio.preload = 'metadata';
  }
  return audio;
}

function persistPrefs(partial: { volume?: number; playbackRate?: number; repeat?: RepeatMode }) {
  if (typeof window === 'undefined') return;
  try {
    const current = JSON.parse(localStorage.getItem('castaminofen.player') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('castaminofen.player', JSON.stringify({ ...current, ...partial }));
  } catch {
    /* storage may be unavailable */
  }
}

function readPrefs() {
  if (typeof window === 'undefined') return { volume: 1, playbackRate: 1, repeat: 'off' as RepeatMode };
  try {
    const parsed = JSON.parse(localStorage.getItem('castaminofen.player') ?? '{}') as {
      volume?: number;
      playbackRate?: number;
      repeat?: RepeatMode;
    };
    return {
      volume: typeof parsed.volume === 'number' ? Math.min(1, Math.max(0, parsed.volume)) : 1,
      playbackRate: typeof parsed.playbackRate === 'number' ? parsed.playbackRate : 1,
      repeat: parsed.repeat === 'one' || parsed.repeat === 'all' ? parsed.repeat : 'off' as RepeatMode
    };
  } catch {
    return { volume: 1, playbackRate: 1, repeat: 'off' as RepeatMode };
  }
}

async function saveProgress(force = false): Promise<void> {
  const el = audio;
  const track = usePlayerStore.getState().track;
  const token = useAuthStore.getState().accessToken;
  if (!el || !track || !token || !Number.isFinite(el.currentTime)) return;

  const episodeId = track.id;
  const second = Math.max(0, Math.floor(el.currentTime));
  const lastPosition = lastSavedPosition.get(episodeId) ?? 0;
  const pendingListened = pendingListenedSeconds.get(episodeId) ?? 0;
  if (!force && second - lastPosition < 15 && pendingListened < 15) return;
  if (force && second === lastPosition && pendingListened < 1) return;

  const existing = progressSaves.get(episodeId);
  if (existing) {
    try {
      await existing;
    } catch {
      // خطای درخواست قبلی نباید عملیات پخش را متوقف کند.
    }
    // اگر هنگام درخواست قبلی پخش متوقف شده باشد، checkpoint نهایی همان قسمت
    // پس از پایان درخواست قبلی ارسال می‌شود؛ Track جدید وارد این درخواست نمی‌شود.
    if (force && usePlayerStore.getState().track?.id === episodeId) await saveProgress(true);
    return;
  }

  const listenedToSend = Math.min(60, Math.floor(pendingListened));
  const duration = Number.isFinite(el.duration) ? Math.floor(el.duration) : track.durationSeconds;
  const task = (async () => {
    await authenticatedRequest('/listener/progress', {
      method: 'POST',
      body: JSON.stringify({
        episodeId,
        positionSeconds: second,
        ...(duration ? { durationSeconds: duration } : {}),
        listenedSeconds: listenedToSend
      })
    });
    lastSavedPosition.set(episodeId, second);
    pendingListenedSeconds.set(episodeId, Math.max(0, pendingListened - listenedToSend));
  })();
  progressSaves.set(episodeId, task);
  try {
    await task;
  } catch {
    // در صورت قطعی API پخش ادامه می‌یابد و زمان شنیدن برای checkpoint بعدی نگه داشته می‌شود.
  } finally {
    if (progressSaves.get(episodeId) === task) progressSaves.delete(episodeId);
  }
}

async function restoreProgress(episodeId: string, fallbackDuration?: number | null): Promise<number> {
  const token = useAuthStore.getState().accessToken;
  if (!token) return 0;
  try {
    const row = await authenticatedRequest<{
      positionSeconds: number;
      durationSeconds?: number | null;
      completedAt?: string | null;
    } | null>(`/listener/progress/${episodeId}`);
    return getResumePosition(row, fallbackDuration);
  } catch {
    return 0;
  }
}

function ensureTrackInQueue(queue: PlayerTrack[], track: PlayerTrack): PlayerTrack[] {
  return queue.some((item) => item.id === track.id) ? queue : [track, ...queue];
}

function isCurrentAudioSource(el: HTMLAudioElement, track: PlayerTrack | null): boolean {
  if (!track || typeof window === 'undefined') return false;
  try {
    const expected = new URL(track.audioUrl, window.location.href).href;
    return el.src === expected;
  } catch {
    return el.src === track.audioUrl;
  }
}

function syncMediaSession(track: PlayerTrack | null, playing: boolean) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (!track) {
    navigator.mediaSession.metadata = null;
    return;
  }
  if (typeof MediaMetadata === 'undefined') return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.creatorName || track.author || track.podcastTitle,
    album: track.podcastTitle,
    artwork: track.artworkUrl ? [{ src: track.artworkUrl, sizes: '512x512', type: 'image/jpeg' }] : []
  });
  navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}

function bindEngine() {
  const el = getAudio();
  if (!el || engineBound) return;
  engineBound = true;
  const prefs = readPrefs();
  el.volume = prefs.volume;
  el.playbackRate = prefs.playbackRate;

  el.addEventListener('loadedmetadata', () => {
    const state = usePlayerStore.getState();
    const track = state.track;
    if (!isCurrentAudioSource(el, track)) return;

    if (pendingResume && pendingResume.generation === loadGeneration && pendingResume.episodeId === track?.id) {
      const seconds = pendingResume.seconds;
      if (seconds > 0 && Number.isFinite(el.duration) && el.duration > seconds) el.currentTime = seconds;
      pendingResume = null;
      if (track) lastObservedTime.set(track.id, el.currentTime);
    }

    usePlayerStore.setState({
      duration: Number.isFinite(el.duration) ? el.duration : track?.durationSeconds ?? 0,
      status: el.paused ? (state.status === 'loading' ? 'paused' : state.status) : 'playing'
    });
  });
  el.addEventListener('timeupdate', () => {
    const state = usePlayerStore.getState();
    const track = state.track;
    if (!isCurrentAudioSource(el, track)) return;
    const current = el.currentTime;
    if (track) {
      const previous = lastObservedTime.get(track.id);
      const listenedDelta = getContinuousListenDelta(previous, current);
      if (listenedDelta > 0) {
        pendingListenedSeconds.set(track.id, (pendingListenedSeconds.get(track.id) ?? 0) + listenedDelta);
      }
      lastObservedTime.set(track.id, current);
    }
    const bufferedEnd = el.buffered.length ? el.buffered.end(el.buffered.length - 1) : 0;
    usePlayerStore.setState({
      currentTime: current,
      duration: Number.isFinite(el.duration) ? el.duration : state.duration,
      buffered: bufferedEnd
    });
    window.dispatchEvent(new CustomEvent('castaminofen:playhead', { detail: current }));
    void saveProgress();
    const sleepUntil = usePlayerStore.getState().sleepUntil;
    if (sleepUntil && Date.now() >= sleepUntil) {
      el.pause();
      usePlayerStore.setState({ sleepUntil: null, status: 'paused' });
    }
  });
  el.addEventListener('play', () => {
    if (!isCurrentAudioSource(el, usePlayerStore.getState().track)) return;
    usePlayerStore.setState({ status: 'playing', error: null, dismissed: false });
    syncMediaSession(usePlayerStore.getState().track, true);
  });
  el.addEventListener('pause', () => {
    if (!isCurrentAudioSource(el, usePlayerStore.getState().track)) return;
    const ended = el.ended;
    if (!ended) usePlayerStore.setState({ status: 'paused' });
    syncMediaSession(usePlayerStore.getState().track, false);
    void saveProgress(true);
  });
  el.addEventListener('waiting', () => {
    if (isCurrentAudioSource(el, usePlayerStore.getState().track)) usePlayerStore.setState({ status: 'buffering' });
  });
  el.addEventListener('playing', () => {
    if (isCurrentAudioSource(el, usePlayerStore.getState().track)) usePlayerStore.setState({ status: 'playing', error: null });
  });
  el.addEventListener('ended', () => {
    if (!isCurrentAudioSource(el, usePlayerStore.getState().track)) return;
    void saveProgress(true);
    const state = usePlayerStore.getState();
    if (state.sleepAtEnd) {
      if (sleepTimer) clearTimeout(sleepTimer);
      sleepTimer = null;
      usePlayerStore.setState({ sleepAtEnd: false, sleepUntil: null, status: 'ended' });
      return;
    }
    const next = resolveNextIndex(state.queueIndex, state.queue.length, state.repeat, true);
    if (state.repeat === 'one') {
      el.currentTime = 0;
      if (state.track) lastObservedTime.set(state.track.id, 0);
      void el.play().catch(() => usePlayerStore.setState({ status: 'error', error: 'Playback failed' }));
      return;
    }
    if (next !== null && state.queue[next]) {
      void usePlayerStore.getState().playQueueIndex(next);
      return;
    }
    usePlayerStore.setState({ status: 'ended' });
  });
  el.addEventListener('error', () => {
    const track = usePlayerStore.getState().track;
    if (!isCurrentAudioSource(el, track)) return;
    const messages: Record<number, string> = {
      1: 'Audio loading was aborted',
      2: 'Audio network error',
      3: 'Audio decoding failed',
      4: 'Audio source is unavailable or unsupported'
    };
    const code = el.error?.code ?? 0;
    usePlayerStore.setState({ status: 'error', error: messages[code] ?? 'Audio could not be played' });
  });

  const onSeek = (event: Event) => {
    const seconds = (event as CustomEvent<number>).detail;
    usePlayerStore.getState().seek(seconds);
  };
  window.addEventListener('castaminofen:seek', onSeek);

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => { void usePlayerStore.getState().play(); });
      navigator.mediaSession.setActionHandler('pause', () => usePlayerStore.getState().pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => usePlayerStore.getState().skip(-15));
      navigator.mediaSession.setActionHandler('seekforward', () => usePlayerStore.getState().skip(15));
      navigator.mediaSession.setActionHandler('previoustrack', () => { void usePlayerStore.getState().previous(); });
      navigator.mediaSession.setActionHandler('nexttrack', () => { void usePlayerStore.getState().next(); });
    } catch {
      /* Media Session actions are optional */
    }
  }
}

async function fetchEpisode(id: string): Promise<PlayerTrack> {
  const response = await fetch(`${API}/catalog/episodes/${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error('Episode is unavailable');
  const body = await response.json() as {
    data?: {
      id: string;
      title: string;
      audioUrl?: string | null;
      durationSeconds?: number | null | undefined;
      imageUrl?: string | null;
      podcast: { title: string; slug: string; coverImageUrl?: string | null; author?: string | null };
    };
  };
  const episode = body.data;
  if (!episode?.audioUrl) throw new Error('Audio is not available for this episode');
  return {
    id: episode.id,
    title: episode.title,
    podcastTitle: episode.podcast.title,
    podcastSlug: episode.podcast.slug,
    author: episode.podcast.author,
    artworkUrl: episode.imageUrl || episode.podcast.coverImageUrl,
    audioUrl: episode.audioUrl,
    durationSeconds: episode.durationSeconds
  };
}

async function fetchPodcastQueue(slug: string, fallback: PlayerTrack): Promise<PlayerTrack[]> {
  try {
    const response = await fetch(`${API}/catalog/podcasts/${encodeURIComponent(slug)}`);
    if (!response.ok) return [fallback];
    const body = await response.json() as {
      data?: {
        title: string;
        slug: string;
        author?: string | null | undefined;
        coverImageUrl?: string | null;
        creator?: { profile?: { displayName: string } | null } | null;
        episodes: { id: string; title: string; audioUrl?: string | null; durationSeconds?: number | null | undefined; imageUrl?: string | null }[];
      };
    };
    const podcast = body.data;
    if (!podcast?.episodes?.length) return [fallback];
    const creatorName = podcast.creator?.profile?.displayName ?? podcast.author;
    const items = podcast.episodes
      .filter((episode) => episode.audioUrl)
      .map((episode) => ({
        id: episode.id,
        title: episode.title,
        podcastTitle: podcast.title,
        podcastSlug: podcast.slug,
        author: podcast.author,
        creatorName,
        artworkUrl: episode.imageUrl || podcast.coverImageUrl,
        audioUrl: episode.audioUrl as string,
        durationSeconds: episode.durationSeconds
      }));
    if (!items.some((item) => item.id === fallback.id)) return [fallback, ...items];
    return items;
  } catch {
    return [fallback];
  }
}

const prefs = typeof window === 'undefined' ? { volume: 1, playbackRate: 1, repeat: 'off' as RepeatMode } : readPrefs();

export const usePlayerStore = create<PlayerState & PlayerActions>((set, get) => ({
  track: null,
  queue: [],
  queueIndex: 0,
  status: 'idle',
  currentTime: 0,
  duration: 0,
  buffered: 0,
  error: null,
  expanded: false,
  dismissed: false,
  queueOpen: false,
  repeat: prefs.repeat,
  shuffle: false,
  playbackRate: prefs.playbackRate,
  volume: prefs.volume,
  muted: false,
  sleepUntil: null,
  sleepAtEnd: false,
  commentsOpen: false,

  play: async () => {
    bindEngine();
    const el = getAudio();
    if (!el?.src) return;
    try {
      await el.play();
    } catch (error) {
      const message = error instanceof Error && error.name === 'NotAllowedError'
        ? 'Playback requires a user interaction'
        : 'Playback was blocked or failed';
      set({ status: 'error', error: message });
    }
  },
  pause: () => {
    getAudio()?.pause();
  },
  toggle: async () => {
    const el = getAudio();
    if (!el) return;
    if (el.paused) await get().play();
    else get().pause();
  },
  seek: (seconds: number) => {
    const el = getAudio();
    if (!el || !Number.isFinite(seconds) || seconds < 0) return;
    const duration = Number.isFinite(el.duration) ? el.duration : get().duration;
    el.currentTime = duration > 0 ? Math.min(seconds, duration) : seconds;
    const track = get().track;
    if (track) lastObservedTime.set(track.id, el.currentTime);
    set({ currentTime: el.currentTime });
    window.dispatchEvent(new CustomEvent('castaminofen:playhead', { detail: el.currentTime }));
    void saveProgress(true);
  },
  skip: (delta: number) => {
    get().seek(get().currentTime + delta);
  },
  next: async () => {
    const state = get();
    const next = resolveNextIndex(state.queueIndex, state.queue.length, state.repeat === 'one' ? 'off' : state.repeat, false);
    if (next === null) return;
    await get().playQueueIndex(next);
  },
  previous: async () => {
    if (get().currentTime > 3) {
      get().seek(0);
      return;
    }
    const prev = resolvePrevIndex(get().queueIndex, get().queue.length);
    await get().playQueueIndex(prev);
  },
  loadTrack: async (track, options) => {
    bindEngine();
    const el = getAudio();
    if (!el) return;
    episodeLookupGeneration += 1;
    const generation = ++loadGeneration;
    if (!track.audioUrl.trim()) {
      set({ status: 'error', error: 'Audio source is unavailable' });
      return;
    }
    const current = get().track;
    const same = current?.id === track.id && current.audioUrl === track.audioUrl;

    if (same) {
      const queue = ensureTrackInQueue(options?.queue ?? get().queue, track);
      const queueIndex = Math.max(0, queue.findIndex((item) => item.id === track.id));
      set({
        track: { ...current!, ...track },
        queue,
        queueIndex,
        dismissed: false,
        error: null,
        duration: track.durationSeconds ?? get().duration
      });
      if (options?.startAtSeconds !== undefined && Number.isFinite(options.startAtSeconds) && options.startAtSeconds >= 0) {
        get().seek(options.startAtSeconds);
      }
      if (options?.autoplay !== false) await get().play();
      return;
    }

    // قبل از جایگزینی Track، صدای قبلی متوقف و آخرین checkpoint آن ثبت می‌شود.
    // این ترتیب مانع ثبت زمان Track قبلی زیر شناسه Track جدید خواهد شد.
    if (current) {
      el.pause();
      await saveProgress(true);
    }
    if (generation !== loadGeneration) return;

    const suppliedQueue = options?.queue;
    const queue = ensureTrackInQueue(suppliedQueue?.length ? suppliedQueue : [track], track);
    const queueIndex = Math.max(0, queue.findIndex((item) => item.id === track.id));
    set({
      track: { ...track, creatorName: track.creatorName ?? queue[queueIndex]?.creatorName },
      queue,
      queueIndex,
      status: 'loading',
      currentTime: 0,
      duration: track.durationSeconds ?? 0,
      buffered: 0,
      error: null,
      dismissed: false
    });
    syncMediaSession(track, false);

    const explicitStart = options?.startAtSeconds;
    const restoredPosition = explicitStart !== undefined && Number.isFinite(explicitStart) && explicitStart >= 0
      ? explicitStart
      : await restoreProgress(track.id, track.durationSeconds);
    if (generation !== loadGeneration || get().track?.id !== track.id) return;

    pendingResume = { generation, episodeId: track.id, seconds: restoredPosition };
    lastObservedTime.set(track.id, 0);
    const offlineAvailable = await isEpisodeAvailableOffline(track.audioUrl).catch(() => false);
    if (generation !== loadGeneration || get().track?.id !== track.id) return;
    el.pause();
    // A cached CORS response is replayed by the service worker for an anonymous media request.
    // Uncached sources retain the browser's default cross-origin media behavior.
    el.crossOrigin = offlineAvailable ? 'anonymous' : null;
    el.src = track.audioUrl;
    el.playbackRate = get().playbackRate;
    el.volume = get().muted ? 0 : get().volume;
    el.load();

    if (options?.autoplay !== false) await get().play();

    // صف قسمت‌ها در پس‌زمینه دریافت می‌شود تا درخواست شبکه، شروع پخش را معطل نکند.
    if (!suppliedQueue && track.podcastSlug) {
      void fetchPodcastQueue(track.podcastSlug, track).then((fetchedQueue) => {
        if (generation !== loadGeneration || get().track?.id !== track.id) return;
        originalQueue.set(track.podcastSlug, fetchedQueue);
        const nextQueue = get().shuffle ? shuffleKeepingCurrent(fetchedQueue, track.id) : fetchedQueue;
        const nextIndex = Math.max(0, nextQueue.findIndex((item) => item.id === track.id));
        set({
          track: { ...get().track!, creatorName: get().track?.creatorName ?? nextQueue[nextIndex]?.creatorName },
          queue: nextQueue,
          queueIndex: nextIndex
        });
      }).catch(() => {
        // نبود صف پخش مانع پخش Track انتخاب‌شده نمی‌شود.
      });
    }
  },
  syncCurrentProgress: async () => {
    const track = get().track;
    const el = getAudio();
    if (!track || !el || !useAuthStore.getState().accessToken || el.currentTime > 1 || !el.paused) return;
    const generation = loadGeneration;
    const position = await restoreProgress(track.id, track.durationSeconds);
    if (generation !== loadGeneration || get().track?.id !== track.id || !isCurrentAudioSource(el, track)) return;
    if (position > 0 && el.currentTime <= 1) {
      try { el.currentTime = position; } catch { /* metadata may not be ready; normal load restore handles it */ }
      set({ currentTime: position });
      lastObservedTime.set(track.id, position);
    }
  },
  playById: async (episodeId, hint) => {
    const lookupGeneration = ++episodeLookupGeneration;
    const existing = get().queue.find((item) => item.id === episodeId);
    if (existing?.audioUrl) {
      await get().loadTrack({ ...existing, ...hint, audioUrl: existing.audioUrl }, { queue: get().queue });
      return;
    }
    if (hint?.audioUrl) {
      await get().loadTrack({
        id: episodeId,
        title: hint.title ?? 'Episode',
        podcastTitle: hint.podcastTitle ?? '',
        podcastSlug: hint.podcastSlug ?? '',
        ...(hint.author !== undefined ? { author: hint.author } : {}),
        ...(hint.creatorName !== undefined ? { creatorName: hint.creatorName } : {}),
        ...(hint.artworkUrl !== undefined ? { artworkUrl: hint.artworkUrl } : {}),
        audioUrl: hint.audioUrl,
        ...(hint.durationSeconds !== undefined ? { durationSeconds: hint.durationSeconds } : {})
      });
      return;
    }
    set({ status: 'loading', error: null, dismissed: false });
    try {
      const fetchedTrack = await fetchEpisode(episodeId);
      if (lookupGeneration !== episodeLookupGeneration) return;
      await get().loadTrack({ ...fetchedTrack, ...hint, audioUrl: fetchedTrack.audioUrl });
    } catch (error) {
      if (lookupGeneration !== episodeLookupGeneration) return;
      set({ status: 'error', error: error instanceof Error ? error.message : 'Episode is unavailable' });
    }
  },
  setExpanded: (expanded) => set({ expanded, dismissed: expanded ? false : get().dismissed, queueOpen: expanded ? get().queueOpen : false }),
  dismiss: () => {
    getAudio()?.pause();
    set({ dismissed: true, expanded: false, queueOpen: false, commentsOpen: false, status: get().track ? 'paused' : 'idle' });
  },
  setRepeat: (repeat) => {
    persistPrefs({ repeat });
    set({ repeat });
  },
  toggleShuffle: () => {
    const next = !get().shuffle;
    const track = get().track;
    if (!track) {
      set({ shuffle: next });
      return;
    }
    const base = originalQueue.get(track.podcastSlug) ?? get().queue;
    const queue = next ? shuffleKeepingCurrent(base, track.id) : base;
    set({ shuffle: next, queue, queueIndex: Math.max(0, queue.findIndex((item) => item.id === track.id)) });
  },
  cycleRate: () => {
    const current = get().playbackRate;
    const index = RATES.indexOf(current as typeof RATES[number]);
    const next = RATES[(index + 1) % RATES.length] ?? 1;
    const el = getAudio();
    if (el) el.playbackRate = next;
    persistPrefs({ playbackRate: next });
    set({ playbackRate: next });
  },
  setVolume: (volume) => {
    const next = Math.min(1, Math.max(0, volume));
    const el = getAudio();
    if (el) el.volume = get().muted ? 0 : next;
    persistPrefs({ volume: next });
    set({ volume: next, muted: next === 0 });
    if (next > 0 && get().muted) {
      if (el) el.volume = next;
      set({ muted: false, volume: next });
    }
  },
  toggleMute: () => {
    const muted = !get().muted;
    const el = getAudio();
    if (el) el.volume = muted ? 0 : get().volume;
    set({ muted });
  },
  setSleepMinutes: (minutes) => {
    if (sleepTimer) clearTimeout(sleepTimer);
    sleepTimer = null;
    if (minutes == null) {
      set({ sleepUntil: null, sleepAtEnd: false });
      return;
    }
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 720) return;
    const until = Date.now() + minutes * 60_000;
    set({ sleepUntil: until, sleepAtEnd: false });
    sleepTimer = setTimeout(() => {
      getAudio()?.pause();
      set({ sleepUntil: null, sleepAtEnd: false, status: 'paused' });
      sleepTimer = null;
    }, minutes * 60_000);
  },
  // تایمر «پایان قسمت» با رویداد ended کار می‌کند تا قسمت بعدی صف خودکار شروع نشود.
  setSleepAtEnd: (enabled) => {
    if (sleepTimer) clearTimeout(sleepTimer);
    sleepTimer = null;
    set({ sleepAtEnd: enabled, sleepUntil: null });
  },
  // قسمت جاری همیشه در صف باقی می‌ماند؛ عملیات صف فقط آیتم‌های بعدی را جابه‌جا می‌کند.
  addToQueue: (track, playNext = false) => {
    const state = get();
    const base = state.queue.length ? [...state.queue] : (state.track ? [state.track] : []);
    if (state.track?.id === track.id) return;
    const existingIndex = base.findIndex((item) => item.id === track.id);
    if (existingIndex >= 0) base.splice(existingIndex, 1);
    const currentIndex = state.track ? base.findIndex((item) => item.id === state.track?.id) : -1;
    const insertAt = playNext && currentIndex >= 0 ? currentIndex + 1 : base.length;
    base.splice(insertAt, 0, track);
    const nextCurrentIndex = state.track ? base.findIndex((item) => item.id === state.track?.id) : -1;
    set({ queue: base, queueIndex: Math.max(0, nextCurrentIndex) });
    if (state.track?.podcastSlug) originalQueue.set(state.track.podcastSlug, base);
  },
  enqueueById: async (episodeId, hint, playNext = false) => {
    try {
      const existing = get().queue.find((item) => item.id === episodeId);
      if (existing) {
        const candidate = { ...existing, ...hint, audioUrl: existing.audioUrl };
        if (!get().track) {
          await get().loadTrack(candidate, { queue: get().queue, autoplay: false });
          return;
        }
        get().addToQueue(candidate, playNext);
        return;
      }
      const fetched = await fetchEpisode(episodeId);
      const candidate = { ...fetched, ...hint, audioUrl: fetched.audioUrl };
      if (!get().track) {
        const initialQueue = get().queue.length ? [...get().queue, candidate] : [candidate];
        await get().loadTrack(initialQueue[0]!, { queue: initialQueue, autoplay: false });
        return;
      }
      get().addToQueue(candidate, playNext);
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Episode could not be added to the queue' });
    }
  },
  // حذف قسمت در حال پخش ممنوع است تا Track جاری و queueIndex از هم جدا نشوند.
  removeQueueItem: (index) => {
    const state = get();
    if (index < 0 || index >= state.queue.length || state.queue[index]?.id === state.track?.id) return;
    const queue = state.queue.filter((_, itemIndex) => itemIndex !== index);
    const queueIndex = index < state.queueIndex ? state.queueIndex - 1 : state.queueIndex;
    set({ queue, queueIndex: Math.max(0, Math.min(queueIndex, Math.max(0, queue.length - 1))) });
    if (state.track?.podcastSlug) originalQueue.set(state.track.podcastSlug, queue);
  },
  moveQueueItem: (from, to) => {
    const state = get();
    if (from < 0 || to < 0 || from >= state.queue.length || to >= state.queue.length || from === to) return;
    const queue = [...state.queue];
    const [item] = queue.splice(from, 1);
    if (!item) return;
    queue.splice(to, 0, item);
    const queueIndex = state.track ? queue.findIndex((entry) => entry.id === state.track?.id) : -1;
    set({ queue, queueIndex: Math.max(0, queueIndex) });
    if (state.track?.podcastSlug) originalQueue.set(state.track.podcastSlug, queue);
  },
  clearQueue: () => {
    const current = get().track;
    set({ queue: current ? [current] : [], queueIndex: 0 });
    if (current?.podcastSlug) originalQueue.set(current.podcastSlug, current ? [current] : []);
  },
  setQueueOpen: (queueOpen) => set({ queueOpen }),
  setCommentsOpen: (commentsOpen) => set({ commentsOpen }),
  playQueueIndex: async (index) => {
    const item = get().queue[index];
    if (!item) return;
    await get().loadTrack(item, { queue: get().queue, autoplay: true });
  }
}));

export const PLAYBACK_RATES = RATES;
