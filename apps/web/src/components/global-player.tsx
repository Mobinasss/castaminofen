'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ChevronDown,
  Check,
  Download,
  ArrowDown,
  ArrowUp,
  ListMusic,
  MessageCircle,
  LoaderCircle,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { EpisodeFavoriteButton } from '@/components/listener-actions';
import { AddToPlaylistButton } from '@/components/add-to-playlist-button';
import { ShareInMessageButton } from '@/components/share-in-message-button';
import { MediaMenu } from '@/components/media-menu';
import { formatClock } from '@/lib/player-queue';
import { usePlayerStore, type PlayerTrack } from '@/lib/player-store';
import { useAuthStore } from '@/lib/auth-store';
import { downloadEpisodeOffline, isEpisodeAvailableOffline } from '@/lib/offline-audio';
import { useTranslations } from 'next-intl';
import { PodcastArtwork } from '@/components/podcast-artwork';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

const playerCopy = {
  en: {
    prev: 'Previous track', back15: 'Back 15 seconds', pause: 'Pause', play: 'Play',
    fwd15: 'Forward 15 seconds', next: 'Next track', expand: 'Expand player',
    collapse: 'Collapse player', close: 'Close player', noWave: 'Playback progress',
    progress: 'Playback progress', shuffle: 'Shuffle', repeat: 'Repeat', speed: 'Playback speed',
    queue: 'Queue', sleep: 'Sleep timer', share: 'Share episode', comments: 'Comments',
    mute: 'Mute', volume: 'Volume', download: 'Download for offline listening', downloaded: 'Available offline'
  },
  fa: {
    prev: 'قطعه قبلی', back15: '۱۵ ثانیه عقب', pause: 'مکث', play: 'پخش',
    fwd15: '۱۵ ثانیه جلو', next: 'قطعه بعدی', expand: 'باز کردن پخش‌کننده',
    collapse: 'جمع کردن پخش‌کننده', close: 'بستن پخش‌کننده', noWave: 'میزان پیشرفت پخش',
    progress: 'میزان پیشرفت پخش', shuffle: 'پخش تصادفی', repeat: 'تکرار', speed: 'سرعت پخش',
    queue: 'صف پخش', sleep: 'تایمر خواب', share: 'اشتراک‌گذاری قسمت', comments: 'دیدگاه‌ها',
    mute: 'بی‌صدا کردن', volume: 'بلندی صدا', download: 'ذخیره برای گوش دادن آفلاین', downloaded: 'برای گوش دادن آفلاین ذخیره شده'
  }
} as const;

type Marker = { id: string; at: number; body?: string };

function ProgressBar({
  current,
  duration,
  buffered,
  markers,
  onSeek,
  label,
  waveformPeaks,
  waveformPending = false
}: {
  current: number;
  duration: number;
  buffered: number;
  markers?: Marker[];
  onSeek: (seconds: number) => void;
  label: string;
  waveformPeaks?: number[];
  waveformPending?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const ratio = duration > 0 ? Math.min(1, current / duration) : 0;
  const displayPeaks = waveformPeaks?.length ? Array.from({ length: Math.min(220, waveformPeaks.length) }, (_, index) => {
    const start = Math.floor((index * waveformPeaks.length) / Math.min(220, waveformPeaks.length));
    const end = Math.floor(((index + 1) * waveformPeaks.length) / Math.min(220, waveformPeaks.length));
    return Math.max(...waveformPeaks.slice(start, Math.max(start + 1, end)));
  }) : [];
  const bufferRatio = duration > 0 ? Math.min(1, buffered / duration) : 0;

  function secondsFromClientX(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || duration <= 0) return 0;
    const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const x = rtl ? rect.right - clientX : clientX - rect.left;
    return Math.min(duration, Math.max(0, (x / rect.width) * duration));
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    onSeek(secondsFromClientX(event.clientX));
  }
  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    onSeek(secondsFromClientX(event.clientX));
  }

  return (
    <div className="player-progress">
      <span className="player-time">{formatClock(current)}</span>
      <div
        ref={trackRef}
        className="player-progress-track"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.floor(duration) || 0}
        aria-valuenow={Math.floor(current)}
        aria-valuetext={formatClock(current)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') onSeek(current + 5);
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') onSeek(current - 5);
        }}
      >
        {displayPeaks.length > 0 || waveformPending ? (
          <span className={`player-waveform${waveformPending && !displayPeaks.length ? ' player-waveform--loading' : ''}`} aria-hidden="true">{(displayPeaks.length ? displayPeaks : Array.from({ length: 72 }, (_, index) => 0.18 + ((index * 17) % 61) / 100)).map((peak, index) => (
            <i key={index} className={index / (displayPeaks.length || 72) <= ratio ? 'is-played' : ''} style={{ height: `${Math.max(8, Math.min(100, peak * 100))}%`, animationDelay: `${(index % 12) * -0.09}s` }} />
          ))}</span>
        ) : (
          <><i className="player-progress-buffer" style={{ width: `${bufferRatio * 100}%` }} /><i className="player-progress-fill" style={{ width: `${ratio * 100}%` }} /></>
        )}
        <b className="player-progress-thumb" style={{ insetInlineStart: `${ratio * 100}%` }} />
        {markers?.map((marker) => (
          <button
            key={marker.id}
            type="button"
            className="player-progress-marker"
            style={{ insetInlineStart: `${duration > 0 ? (marker.at / duration) * 100 : 0}%` }}
            aria-label={formatClock(marker.at)}
            title={marker.body ? `${formatClock(marker.at)} · ${marker.body}` : formatClock(marker.at)}
            onClick={(event) => {
              event.stopPropagation();
              onSeek(marker.at);
            }}
          />
        ))}
      </div>
      <span className="player-time">{formatClock(duration)}</span>
    </div>
  );
}

function Artwork({ track, size }: { track: PlayerTrack | null; size: 'mini' | 'hero' }) {
  if (track?.artworkUrl) return <PodcastArtwork src={track.artworkUrl} source="episode" className={`player-art player-art--${size}`} fallback={<div className={`player-art player-art--${size} player-art--empty`} aria-hidden="true">♫</div>} />;
  return <div className={`player-art player-art--${size} player-art--empty`} aria-hidden="true">♫</div>;
}

export function GlobalPlayer({ locale }: { locale: 'en' | 'fa' }) {
  const t = useTranslations('globalPlayer');
  
  const copy = playerCopy[locale];
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const track = usePlayerStore((s) => s.track);
  const status = usePlayerStore((s) => s.status);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const buffered = usePlayerStore((s) => s.buffered);
  const error = usePlayerStore((s) => s.error);
  const expanded = usePlayerStore((s) => s.expanded);
  const dismissed = usePlayerStore((s) => s.dismissed);
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const queueOpen = usePlayerStore((s) => s.queueOpen);
  const repeat = usePlayerStore((s) => s.repeat);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const sleepUntil = usePlayerStore((s) => s.sleepUntil);
  const sleepAtEnd = usePlayerStore((s) => s.sleepAtEnd);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [waveformStatus, setWaveformStatus] = useState<'loading' | 'ready' | 'pending' | 'unavailable'>('loading');
  const [sleepOpen, setSleepOpen] = useState(false);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [offlineProgress, setOfflineProgress] = useState<number | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);
  const [offlineError, setOfflineError] = useState('');

  useEffect(() => {
    if (user) void usePlayerStore.getState().syncCurrentProgress();
  }, [user?.id]);

  const playing = status === 'playing' || status === 'buffering';
  const busy = status === 'loading' || status === 'buffering';

  useEffect(() => {
    if (!track) {
      setWaveformPeaks([]);
      setWaveformStatus('unavailable');
      return;
    }
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    setWaveformPeaks([]);
    setWaveformStatus('loading');
    const loadWaveform = async () => {
      try {
        const response = await fetch(`${API}/catalog/episodes/${track.id}/waveform`);
        if (!response.ok) throw new Error(`Waveform request failed (${response.status})`);
        const payload = await response.json() as { data?: { status?: string; peaks?: number[] } };
        if (cancelled) return;
        const data = payload.data;
        if (data?.status === 'ready' && Array.isArray(data.peaks) && data.peaks.length > 0) {
          setWaveformPeaks(data.peaks.filter((peak) => Number.isFinite(peak)).map((peak) => Math.max(0, Math.min(1, peak))));
          setWaveformStatus('ready');
        } else if (data?.status === 'pending') {
          setWaveformStatus('pending');
          attempts += 1;
          if (attempts < 40) retryTimer = setTimeout(() => void loadWaveform(), 5_000);
          else setWaveformStatus('unavailable');
        } else {
          setWaveformStatus('unavailable');
        }
      } catch {
        if (!cancelled) {
          attempts += 1;
          if (attempts < 8) { setWaveformStatus('pending'); retryTimer = setTimeout(() => void loadWaveform(), 5_000); }
          else setWaveformStatus('unavailable');
        }
      }
    };
    void loadWaveform();
    return () => { cancelled = true; if (retryTimer) clearTimeout(retryTimer); };
  }, [track?.id]);

  useEffect(() => {
    let active = true;
    setOfflineReady(false);
    setOfflineError('');
    if (track) void isEpisodeAvailableOffline(track.audioUrl).then((ready) => { if (active) setOfflineReady(ready); }).catch(() => undefined);
    return () => { active = false; };
  }, [track?.id, track?.audioUrl]);

  async function saveOffline() {
    if (!track || offlineBusy || offlineReady) return;
    setOfflineBusy(true);
    setOfflineError('');
    try {
      await downloadEpisodeOffline({
        id: track.id,
        title: track.title,
        podcastTitle: track.podcastTitle,
        podcastSlug: track.podcastSlug,
        audioUrl: track.audioUrl,
        ...(track.artworkUrl !== undefined ? { artworkUrl: track.artworkUrl } : {}),
        ...(track.author !== undefined ? { author: track.author } : {}),
        ...(track.creatorName !== undefined ? { creatorName: track.creatorName } : {}),
        ...(track.durationSeconds !== undefined ? { durationSeconds: track.durationSeconds } : {})
      }, (state) => setOfflineProgress(state.percent));
      setOfflineReady(true);
    } catch (cause) {
      setOfflineError(cause instanceof Error ? cause.message : 'Offline download failed.');
    } finally {
      setOfflineBusy(false);
      setOfflineProgress(null);
    }
  }

  useEffect(() => {
    if (!track) {
      setMarkers([]);
      return;
    }
    let cancelled = false;
    fetch(`${API}/social/episodes/${track.id}/comments`)
      .then((r) => r.json())
      .then((body: { data?: { items?: { id: string; timestampSeconds: number; body?: string; anchorCurrent?: boolean }[] } }) => {
        if (cancelled) return;
        setMarkers((body.data?.items ?? []).filter((c) => c.anchorCurrent !== false).map((c) => ({
          id: c.id,
          at: c.timestampSeconds,
          ...(c.body !== undefined ? { body: c.body } : {})
        })));
      })
      .catch(() => {
        if (!cancelled) setMarkers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [track?.id]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') usePlayerStore.getState().setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  if (!track || dismissed) return null;



  const controls = (
    <div className="player-transport">
      <button type="button" className="player-icon-btn" aria-label={copy.prev} onClick={() => void usePlayerStore.getState().previous()}>
        <SkipBack size={18} className="icon-flip" />
      </button>
      <button type="button" className="player-icon-btn" aria-label={copy.back15} onClick={() => usePlayerStore.getState().skip(-15)}>
        <span className="player-skip-label">15</span>
      </button>
      <button
        type="button"
        className="player-play"
        aria-label={playing ? copy.pause : copy.play}
        disabled={status === 'loading'}
        onClick={() => void usePlayerStore.getState().toggle()}
      >
        {busy ? <LoaderCircle size={22} className="player-spin" /> : playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} className="icon-flip" fill="currentColor" />}
      </button>
      <button type="button" className="player-icon-btn" aria-label={copy.fwd15} onClick={() => usePlayerStore.getState().skip(15)}>
        <span className="player-skip-label">15</span>
      </button>
      <button type="button" className="player-icon-btn" aria-label={copy.next} onClick={() => void usePlayerStore.getState().next()}>
        <SkipForward size={18} className="icon-flip" />
      </button>
    </div>
  );

  return (
    <>
      <div className={`mini-player${expanded ? ' mini-player--hidden' : ''}`} aria-label={t('miniPlayer')} onClick={() => usePlayerStore.getState().setExpanded(true)}>
        <button type="button" className="mini-player-main" onClick={() => usePlayerStore.getState().setExpanded(true)} aria-label={copy.expand}>
          <Artwork track={track} size="mini" />
          <div className="mini-player-copy">
            <strong>{track.title}</strong>
            <span>{track.podcastTitle}</span>
          </div>
        </button>
        <button type="button" className="player-play player-play--mini" aria-label={playing ? copy.pause : copy.play} onClick={(event) => { event.stopPropagation(); void usePlayerStore.getState().toggle(); }}>
          {busy ? <LoaderCircle size={16} className="player-spin" /> : playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} className="icon-flip" fill="currentColor" />}
        </button>
        <button type="button" className="player-icon-btn mini-player-next" aria-label={copy.next} onClick={(event) => { event.stopPropagation(); void usePlayerStore.getState().next(); }}>
          <SkipForward size={17} className="icon-flip" />
        </button>
        <button type="button" className="player-icon-btn" aria-label={copy.close} onClick={(event) => { event.stopPropagation(); usePlayerStore.getState().dismiss(); }}>
          <X size={16} />
        </button>
            <div className="mini-player-progress" aria-hidden="true">
          <i style={{ width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%` }} />
        </div>
      </div>

      {expanded ? (
        <div className="player-expanded" role="dialog" aria-modal="true" aria-label={t('expandedPlayer')}>
          <div className="player-expanded-toolbar">
            <button type="button" className="player-icon-btn" aria-label={copy.collapse} onClick={() => usePlayerStore.getState().setExpanded(false)}>
              <ChevronDown size={22} />
            </button>
            <span className="player-expanded-kicker">{track.podcastTitle}</span>
            <button type="button" className="player-icon-btn" aria-label={copy.close} onClick={() => usePlayerStore.getState().dismiss()}>
              <X size={18} />
            </button>
          </div>
          <div className="player-expanded-body">
            <Artwork track={track} size="hero" />
            <div className="player-expanded-meta">
              <h2 className="player-marquee"><span>{track.title}</span></h2>
              <p className="player-marquee"><span>
                <Link href={`/${locale}/podcasts/${track.podcastSlug}`}>{track.podcastTitle}</Link>
                {(track.creatorName || track.author) ? ` · ${track.creatorName || track.author}` : ''}
              </span></p>
              {error ? <p className="player-error" role="alert">{error}</p> : null}
              {offlineError ? <p className="player-error" role="alert">{offlineError}</p> : null}
              <p className="player-progress-caption">{waveformStatus === 'pending' || waveformStatus === 'loading' ? (t('preparingAudioWaveform')) : waveformStatus === 'ready' ? (t('audioWaveform')) : copy.noWave}</p>
              <ProgressBar
                current={currentTime}
                duration={duration}
                buffered={buffered}
                markers={markers}
                {...(waveformStatus === 'ready' ? { waveformPeaks } : {})}
                waveformPending={waveformStatus === 'loading' || waveformStatus === 'pending'}
                onSeek={(seconds) => usePlayerStore.getState().seek(seconds)}
                label={copy.progress}
              />
              {controls}
              <div className="player-expanded-actions">
                <button
                  type="button"
                  className={`player-chip player-icon-only${shuffle ? ' is-on' : ''}`}
                  title={copy.shuffle} aria-label={copy.shuffle} aria-pressed={shuffle}
                  onClick={() => usePlayerStore.getState().toggleShuffle()}
                >
                  <Shuffle size={14} />
                </button>
                <button
                  type="button"
                  className={`player-chip player-icon-only${repeat !== 'off' ? ' is-on' : ''}`}
                  title={copy.repeat} aria-label={copy.repeat} aria-pressed={repeat !== 'off'}
                  onClick={() => usePlayerStore.getState().setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}
                >
                  {repeat === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />} 
                </button>
                <button type="button" className="player-chip player-icon-only" title={copy.speed} onClick={() => usePlayerStore.getState().cycleRate()} aria-label={copy.speed}>
                  {playbackRate}×
                </button>
                <button type="button" className={`player-chip player-icon-only${queueOpen ? ' is-on' : ''}`} title={copy.queue} aria-label={copy.queue} onClick={() => usePlayerStore.getState().setQueueOpen(!queueOpen)}>
                  <ListMusic size={14} />
                </button>
                <button type="button" className={`player-chip player-icon-only player-download-ring${offlineReady ? ' is-on' : ''}`} title={copy.download} onClick={() => void saveOffline()} disabled={offlineBusy || offlineReady} aria-label={offlineBusy ? `${copy.download} ${offlineProgress ?? 0}%` : copy.download}>
                  {offlineBusy ? <Download size={14} /> : offlineReady ? <Check size={14} /> : <Download size={14} />}
                  {offlineBusy ? <svg className={`player-download-ring-svg${offlineProgress === null ? ' is-indeterminate' : ''}`} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" pathLength="100" style={{ strokeDasharray: 100, strokeDashoffset: `${100 - (offlineProgress ?? 28)}` }} /></svg> : null}
                </button>
                <button type="button" className={`player-chip player-icon-only${sleepUntil || sleepAtEnd ? ' is-on' : ''}`} title={t('sleepTimer')} aria-label={t('sleepTimer')} onClick={() => setSleepOpen((v) => !v)}>
                  <Timer size={14} />
                </button>
                <EpisodeFavoriteButton episodeId={track.id} locale={locale} compact />
                <AddToPlaylistButton episodeId={track.id} locale={locale} compact />
                <ShareInMessageButton title={track.title} href={`/${locale}/episodes/${track.id}`} locale={locale} className="player-chip player-icon-only" />
                <button
                  type="button"
                  className="player-chip player-chip--mobile player-icon-only" title={copy.comments} aria-label={copy.comments}
                  onClick={() => {
                    usePlayerStore.getState().setCommentsOpen(true);
                    if (window.location.pathname !== `/${locale}/episodes/${track.id}`) {
                      router.push(`/${locale}/episodes/${track.id}`);
                    }
                  }}
                >
                  <MessageCircle size={14} />
                </button>
                <MediaMenu
                  locale={locale}
                  items={[
                    { label: t('openEpisode'), onSelect: () => { router.push(`/${locale}/episodes/${track.id}`); } },
                    { label: t('openPodcast'), onSelect: () => { window.location.href = `/${locale}/podcasts/${track.podcastSlug}`; } },
                    { label: t('copyLink'), onSelect: () => { void navigator.clipboard.writeText(`${window.location.origin}/${locale}/episodes/${track.id}`); } }
                  ]}
                />
              </div>
              <label className="player-volume">
                <button type="button" className="player-icon-btn" aria-label={copy.mute} onClick={() => usePlayerStore.getState().toggleMute()}>
                  {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  aria-label={copy.volume}
                  onChange={(event) => usePlayerStore.getState().setVolume(Number(event.target.value))}
                />
              </label>
              {sleepOpen ? (
                <div className="player-sleep" role="group" aria-label={copy.sleep}>
                  {[5, 15, 30, 45, 60].map((m) => (
                    <button key={m} type="button" className="player-chip" onClick={() => { usePlayerStore.getState().setSleepMinutes(m); setSleepOpen(false); }}>
                      {t('min', { m })}
                    </button>
                  ))}
                  <button type="button" className={`player-chip${sleepAtEnd ? ' is-on' : ''}`} aria-pressed={sleepAtEnd} onClick={() => { usePlayerStore.getState().setSleepAtEnd(!sleepAtEnd); setSleepOpen(false); }}>
                    {t('endOfEpisode')}
                  </button>
                  <button type="button" className="player-chip" onClick={() => { usePlayerStore.getState().setSleepMinutes(null); setSleepOpen(false); }}>
                    {t('off')}
                  </button>
                </div>
              ) : null}
              {user ? null : <p className="player-hint">{t('signInToSync')}</p>}
              {queueOpen ? (
                <ol className="player-queue">
                  {queue.map((item, index) => (
                    <li key={item.id} className={item.id === track.id ? 'is-current' : ''}>
                      <button type="button" className={item.id === track.id ? 'is-current' : ''} onClick={() => void usePlayerStore.getState().playQueueIndex(index)}>
                        <strong>{item.title}</strong>
                        <span>{item.podcastTitle}</span>
                      </button>
                      {item.id !== track.id ? (
                        <span className="player-queue-actions">
                          <button type="button" aria-label={t('moveUp')} disabled={index === 0 || index === queueIndex + 1} onClick={() => usePlayerStore.getState().moveQueueItem(index, index - 1)}><ArrowUp size={14}/></button>
                          <button type="button" aria-label={t('moveDown')} disabled={index === queue.length - 1 || index === queueIndex - 1} onClick={() => usePlayerStore.getState().moveQueueItem(index, index + 1)}><ArrowDown size={14}/></button>
                          <button type="button" aria-label={t('removeFromQueue')} onClick={() => usePlayerStore.getState().removeQueueItem(index)}><X size={14}/></button>
                        </span>
                      ) : null}
                    </li>
                  ))}
                  {queue.length > 1 ? <li className="player-queue-footer"><button type="button" onClick={() => usePlayerStore.getState().clearQueue()}>{t('clearQueueKeepCurrent')}</button></li> : null}
                </ol>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
