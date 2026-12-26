'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Dialog } from '@castaminofen/ui';
import { formatClock } from '@/lib/player-queue';
import { fallbackSlug, isHttpUrl, probeAudio, slugify, SLUG_RE } from '@/lib/studio-utils';
import { authenticatedRequest } from '@/lib/auth-api';
import { PodcastArtwork } from '@/components/podcast-artwork';

export type StudioEpisode = {
  id: string;
  podcastId: string;
  title: string;
  slug: string;
  description?: string | null;
  subtitle?: string | null;
  author?: string | null;
  websiteUrl?: string | null;
  episodeType?: 'FULL'|'TRAILER'|'BONUS';
  episodeNumber?: number | null;
  seasonNumber?: number | null;
  audioUrl: string | null;
  imageUrl?: string | null;
  isExplicit?: boolean;
  status?: 'DRAFT'|'PUBLISHED'|'SCHEDULED'|'ARCHIVED';
  scheduledAt?: string | null;
};
export type EpisodeCreate = { podcastId: string; title: string; slug: string; subtitle?: string; description?: string; author?: string; websiteUrl?: string; episodeType?: 'FULL'|'TRAILER'|'BONUS'; episodeNumber?: number; seasonNumber?: number; audioUrl?: string; audioMimeType?: string; audioFileSize?: number; durationSeconds?: number; imageUrl?: string; isExplicit: boolean; status?: 'DRAFT'|'PUBLISHED'|'SCHEDULED'|'ARCHIVED'; scheduledAt?: string };
export type EpisodePatch = { title?: string; subtitle?: string; description?: string; author?: string; websiteUrl?: string; episodeType?: 'FULL'|'TRAILER'|'BONUS'; episodeNumber?: number; seasonNumber?: number; audioUrl?: string; audioMimeType?: string; audioFileSize?: number; durationSeconds?: number; imageUrl?: string; isExplicit?: boolean; status?: 'DRAFT'|'PUBLISHED'|'SCHEDULED'|'ARCHIVED'; scheduledAt?: string };

type Props = {
  open: boolean;
  mode: 'create' | 'edit';
  organizationId: string;
  podcasts: { id: string; title: string }[];
  defaultPodcastId: string;
  episode?: StudioEpisode | null;
  busy: boolean;
  error: string;
  onClose: () => void;
  onCreate: (value: EpisodeCreate) => void | Promise<void>;
  onPatch: (id: string, value: EpisodePatch) => void | Promise<void>;
};

export function StudioEpisodeDialog(props: Props) {
  const t = useTranslations('creatorStudio');
  return (
    <Dialog
      open={props.open}
      title={props.mode === 'create' ? t('newEpisode') : t('editEpisode')}
      description={t('episodeDialogDescription')}
      onClose={() => { if (!props.busy) props.onClose(); }}
    >
      {props.open ? <EpisodeForm {...props} /> : null}
    </Dialog>
  );
}

function EpisodeForm({ mode, podcasts, organizationId, defaultPodcastId, episode, busy, error, onClose, onCreate, onPatch }: Props) {
  const t = useTranslations('creatorStudio');
  const editing = mode === 'edit' && episode;
  const [podcastId, setPodcastId] = useState(episode?.podcastId ?? defaultPodcastId);
  const [title, setTitle] = useState(episode?.title ?? '');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState(episode?.description ?? '');
  const [subtitle, setSubtitle] = useState(episode?.subtitle ?? '');
  const [author, setAuthor] = useState(episode?.author ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(episode?.websiteUrl ?? '');
  const [episodeType, setEpisodeType] = useState<'FULL'|'TRAILER'|'BONUS'>(episode?.episodeType ?? 'FULL');
  const [episodeNumber, setEpisodeNumber] = useState(episode?.episodeNumber?.toString() ?? '');
  const [seasonNumber, setSeasonNumber] = useState(episode?.seasonNumber?.toString() ?? '');
  const [audioUrl, setAudioUrl] = useState(episode?.audioUrl ?? '');
  const [imageUrl, setImageUrl] = useState(episode?.imageUrl ?? '');
  const [explicit, setExplicit] = useState(episode?.isExplicit ?? false);
  const [scheduledAt, setScheduledAt] = useState(episode?.scheduledAt ? new Date(episode.scheduledAt).toISOString().slice(0,16) : '');
  const [publishMode, setPublishMode] = useState<'DRAFT'|'PUBLISHED'|'SCHEDULED'>(episode?.status === 'PUBLISHED' ? 'PUBLISHED' : episode?.status === 'SCHEDULED' ? 'SCHEDULED' : 'DRAFT');
  const [fieldError, setFieldError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [multipartSession, setMultipartSession] = useState<{objectKey:string;uploadId:string;sessionKey:string}|null>(null);
  const [multipartXhr, setMultipartXhr] = useState<XMLHttpRequest|null>(null);
  const [uploadedMime, setUploadedMime] = useState('');
  const [uploadedSize, setUploadedSize] = useState<number|undefined>();
  const [uploadedDuration, setUploadedDuration] = useState<number|undefined>();
  const [probe, setProbe] = useState<{ state: 'idle' | 'checking' | 'ok' | 'fail'; duration?: number }>({ state: 'idle' });

  async function checkAudio() {
    const url = audioUrl.trim();
    if (!isHttpUrl(url)) { setProbe({ state: 'fail' }); return; }
    setProbe({ state: 'checking' });
    const duration = await probeAudio(url);
    setProbe(duration === null ? { state: 'fail' } : { state: 'ok', duration });
  }

  function absoluteApiUrl(url: string) {
    if (/^https?:\/\//i.test(url)) return url;
    const api = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '');
    return `${api}${url}`;
  }

  async function probeFile(file: File) {
    const objectUrl = URL.createObjectURL(file);
    try {
      return await new Promise<number | null>((resolve) => {
        const audio = new Audio(objectUrl);
        audio.preload = 'metadata';
        audio.onloadedmetadata = () => resolve(Number.isFinite(audio.duration) ? Math.round(audio.duration) : null);
        audio.onerror = () => resolve(null);
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function readImageDimensions(file: File) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return { width:image.naturalWidth, height:image.naturalHeight };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function uploadMedia(file: File, kind: 'episode-cover'|'episode-audio') {
    if (!episode?.id) { setFieldError(t('saveEpisodeBeforeMediaUpload')); return; }
    setFieldError('');
    setUploading(true);
    setUploadProgress(0);
    try {
      if (kind === 'episode-audio') {
        const allowed = ['audio/mpeg','audio/mp4','audio/aac','audio/x-m4a','audio/wav','audio/x-wav','audio/ogg','audio/flac','audio/x-flac'];
        const max = Number(process.env.NEXT_PUBLIC_PODCAST_AUDIO_MAX_BYTES) || 500*1024*1024;
        if (!allowed.includes(file.type) || file.size > max) throw new Error(t('audioValidation'));
      } else {
        if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10*1024*1024) throw new Error(t('coverValidation'));
      }
      let durationSeconds: number|undefined;
      let width: number|undefined;
      let height: number|undefined;
      if (kind === 'episode-audio') durationSeconds = await probeFile(file) ?? undefined;
      if (kind === 'episode-cover') ({ width,height } = await readImageDimensions(file));
      if (width !== undefined && (width < 300 || (height ?? 0) < 300 || width !== height)) throw new Error(t('coverValidation'));
      if (kind === 'episode-audio' && file.size > 25*1024*1024) {
        const sessionKey = `castaminofen-multipart:${episode.id}:${file.name}:${file.size}:${file.type}`;
        let session = JSON.parse(localStorage.getItem(sessionKey) ?? 'null') as {objectKey:string;uploadId:string;partSize:number;expiresAt:string;parts:Array<{partNumber:number;etag:string}>}|null;
        if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
          if (session) localStorage.removeItem(sessionKey);
          session = await authenticatedRequest<{objectKey:string;uploadId:string;partSize:number;expiresAt:string}>(
            `/organizations/${organizationId}/podcasts/${podcastId}/media/multipart/initiate`,
            { method:'POST', body:JSON.stringify({kind:'episode-audio',episodeId:episode.id,contentType:file.type,size:file.size}) }
          ).then((value) => ({...value,parts:[]}));
          localStorage.setItem(sessionKey, JSON.stringify(session));
        }
        const activeSession = session;
        if (!activeSession) throw new Error(t('uploadFailed'));
        setMultipartSession({objectKey:activeSession.objectKey,uploadId:activeSession.uploadId,sessionKey});
        const persisted = await authenticatedRequest<{parts:Array<{partNumber:number;etag:string}>}>(
          `/organizations/${organizationId}/podcasts/${podcastId}/media/multipart/parts`,
          { method:'POST', body:JSON.stringify({objectKey:activeSession.objectKey,uploadId:activeSession.uploadId}) }
        );
        for (const part of persisted.parts) {
          if (!activeSession.parts.some((existing) => existing.partNumber === part.partNumber)) {
            activeSession.parts.push({partNumber:part.partNumber,etag:part.etag});
          }
        }
        activeSession.parts.sort((a,b) => a.partNumber-b.partNumber);
        localStorage.setItem(sessionKey, JSON.stringify(activeSession));
        const partCount = Math.ceil(file.size/activeSession.partSize);
        for (let partNumber=1; partNumber<=partCount; partNumber++) {
          if (activeSession.parts.some((part) => part.partNumber === partNumber)) continue;
          const start = (partNumber-1)*activeSession.partSize;
          const end = Math.min(start+activeSession.partSize,file.size);
          const partGrant = await authenticatedRequest<{partUrl:string}>(
            `/organizations/${organizationId}/podcasts/${podcastId}/media/multipart/part`,
            { method:'POST', body:JSON.stringify({objectKey:activeSession.objectKey,uploadId:activeSession.uploadId,partNumber}) }
          );
          await new Promise<void>((resolve,reject) => {
            const xhr = new XMLHttpRequest();
            setMultipartXhr(xhr);
            xhr.open('PUT', partGrant.partUrl);
            xhr.setRequestHeader('Content-Type', file.type);
            xhr.upload.onprogress = (event) => {
              if (event.lengthComputable) {
                const overall = ((partNumber-1)*activeSession.partSize + event.loaded)/(file.size)*100;
                setUploadProgress(Math.min(100,Math.round(overall)));
              }
            };
            xhr.onload = () => {
              setMultipartXhr(null);
              if (xhr.status >= 200 && xhr.status < 300) {
                const etag = xhr.getResponseHeader('ETag')?.replace(/"/g,'') ?? '';
                if (!etag) { reject(new Error('Multipart server did not return an ETag')); return; }
                activeSession.parts.push({partNumber,etag});
                localStorage.setItem(sessionKey, JSON.stringify(activeSession));
                resolve();
              } else reject(new Error(`Multipart part upload failed (${xhr.status})`));
            };
            xhr.onerror = () => {
              setMultipartXhr(null);
              reject(new Error('Multipart upload network error'));
            };
            xhr.send(file.slice(start,end));
          });
        }
        const completed = await authenticatedRequest<{publicUrl:string}>(
          `/organizations/${organizationId}/podcasts/${podcastId}/media/multipart/complete`,
          { method:'POST', body:JSON.stringify({episodeId:episode.id,objectKey:activeSession.objectKey,uploadId:activeSession.uploadId,durationSeconds,parts:activeSession.parts}) }
        );
        localStorage.removeItem(sessionKey);
        setMultipartSession(null);
        setAudioUrl(absoluteApiUrl(completed.publicUrl));
        setUploadedMime(file.type);
        setUploadedSize(file.size);
        setUploadedDuration(durationSeconds);
        setProbe(durationSeconds ? {state:'ok',duration:durationSeconds}:{state:'idle'});
        return;
      }
      const grant = await authenticatedRequest<{uploadUrl:string;fields:Record<string,string>;objectKey:string}>(
        `/organizations/${organizationId}/podcasts/${podcastId}/media/upload-url`,
        { method:'POST', body:JSON.stringify({kind,episodeId:episode.id,contentType:file.type,size:file.size,width,height}) }
      );
      await new Promise<void>((resolve,reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', grant.uploadUrl);
        xhr.upload.onprogress = (event) => { if (event.lengthComputable) setUploadProgress(Math.round(event.loaded/event.total*100)); };
        xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`));
        xhr.onerror = () => reject(new Error('Upload network error'));
        const form = new FormData();
        for (const [key,value] of Object.entries(grant.fields)) form.append(key,value);
        form.append('file',file);
        xhr.send(form);
      });
      const result = await authenticatedRequest<{publicUrl:string}>(
        `/organizations/${organizationId}/podcasts/${podcastId}/media/confirm`,
        { method:'POST', body:JSON.stringify({objectKey:grant.objectKey,durationSeconds,width,height}) }
      );
      if (kind === 'episode-audio') {
        setAudioUrl(absoluteApiUrl(result.publicUrl));
        setUploadedMime(file.type);
        setUploadedSize(file.size);
        setUploadedDuration(durationSeconds);
        setProbe(durationSeconds ? {state:'ok',duration:durationSeconds} : {state:'idle'});
      } else {
        setImageUrl(absoluteApiUrl(result.publicUrl));
      }
    } catch (e) {
      setFieldError(e instanceof Error ? e.message : t('uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function cancelMultipart() {
    if (!multipartSession) return;
    try {
      multipartXhr?.abort();
      await authenticatedRequest(`/organizations/${organizationId}/podcasts/${podcastId}/media/multipart/abort`, {
        method:'POST',
        body:JSON.stringify({objectKey:multipartSession.objectKey,uploadId:multipartSession.uploadId})
      });
      localStorage.removeItem(multipartSession.sessionKey);
      setMultipartSession(null);
    } catch (e) {
      setFieldError(e instanceof Error ? e.message : t('uploadFailed'));
    }
  }

  async function removeMedia(kind: 'cover'|'audio') {
    if (!episode?.id) return;
    setUploading(true);
    setFieldError('');
    try {
      await authenticatedRequest(`/organizations/${organizationId}/podcasts/${podcastId}/media/episode/${episode.id}/${kind}`, { method:'DELETE' });
      if (kind === 'audio') {
        setAudioUrl('');
        setUploadedMime('');
        setUploadedSize(undefined);
        setUploadedDuration(undefined);
        setProbe({state:'idle'});
      } else {
        setImageUrl('');
      }
    } catch (e) {
      setFieldError(e instanceof Error ? e.message : t('uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFieldError('');
    const cleanTitle = title.trim();
    const cleanAudio = audioUrl.trim();
    const cleanImage = imageUrl.trim();
    if (!cleanTitle) return;
    if (publishMode === 'SCHEDULED' && (!scheduledAt || new Date(scheduledAt) <= new Date())) { setFieldError(t('scheduledAtRequired')); return; }
    if ((cleanAudio && !isHttpUrl(cleanAudio)) || (cleanImage && !isHttpUrl(cleanImage))) { setFieldError(t('urlInvalid')); return; }
    if (editing) {
      const patch: EpisodePatch = {};
      if (cleanTitle !== episode.title) patch.title = cleanTitle;
      if (subtitle !== (episode.subtitle ?? '')) patch.subtitle = subtitle;
      if (description !== (episode.description ?? '')) patch.description = description;
      if (author.trim() !== (episode.author ?? '')) patch.author = author.trim();
      if (websiteUrl.trim() !== (episode.websiteUrl ?? '')) patch.websiteUrl = websiteUrl.trim();
      if (episodeType !== (episode.episodeType ?? 'FULL')) patch.episodeType = episodeType;
      const nextEpisodeNumber = episodeNumber ? Number(episodeNumber) : undefined;
      const nextSeasonNumber = seasonNumber ? Number(seasonNumber) : undefined;
      if (nextEpisodeNumber !== (episode.episodeNumber ?? undefined)) {
        if (nextEpisodeNumber !== undefined) patch.episodeNumber = nextEpisodeNumber;
      }
      if (nextSeasonNumber !== (episode.seasonNumber ?? undefined)) {
        if (nextSeasonNumber !== undefined) patch.seasonNumber = nextSeasonNumber;
      }
      if (explicit !== (episode.isExplicit ?? false)) patch.isExplicit = explicit;
      // The API cannot clear a URL, so an emptied field is treated as "unchanged".
      if (cleanAudio && cleanAudio !== (episode.audioUrl ?? '')) patch.audioUrl = cleanAudio;
      if (cleanImage && cleanImage !== (episode.imageUrl ?? '')) patch.imageUrl = cleanImage;
      if (uploadedMime) patch.audioMimeType = uploadedMime;
      if (uploadedSize !== undefined) patch.audioFileSize = uploadedSize;
      if (uploadedDuration !== undefined) patch.durationSeconds = uploadedDuration;
      if (publishMode === 'SCHEDULED') {
        if (!scheduledAt) { setFieldError(t('scheduledAtRequired')); return; }
        patch.status = 'SCHEDULED';
        patch.scheduledAt = new Date(scheduledAt).toISOString();
      } else if (publishMode === 'PUBLISHED') patch.status = 'PUBLISHED';
      else if (episode.status !== 'DRAFT') patch.status = 'DRAFT';
      if (!Object.keys(patch).length) { setFieldError(t('noChanges')); return; }
      await onPatch(episode.id, patch);
      return;
    }
    const finalSlug = slug.trim() || slugify(cleanTitle) || fallbackSlug('episode');
    if (!SLUG_RE.test(finalSlug)) { setFieldError(t('slugInvalid')); return; }
    await onCreate({
      podcastId,
      title: cleanTitle,
      slug: finalSlug,
      isExplicit: explicit,
      ...(subtitle.trim() ? {subtitle:subtitle.trim()} : {}),
      ...(author.trim() ? {author:author.trim()} : {}),
      ...(websiteUrl.trim() ? {websiteUrl:websiteUrl.trim()} : {}),
      episodeType,
      ...(episodeNumber ? {episodeNumber:Number(episodeNumber)} : {}),
      ...(seasonNumber ? {seasonNumber:Number(seasonNumber)} : {}),
      ...(uploadedMime ? {audioMimeType:uploadedMime} : {}),
      ...(uploadedSize !== undefined ? {audioFileSize:uploadedSize} : {}),
      ...(uploadedDuration !== undefined ? {durationSeconds:uploadedDuration} : {}),
      status: publishMode,
      ...(publishMode === 'SCHEDULED' ? {scheduledAt:new Date(scheduledAt).toISOString()} : {}),
      ...(description.trim() ? { description } : {}),
      ...(cleanAudio ? { audioUrl: cleanAudio } : {}),
      ...(cleanImage ? { imageUrl: cleanImage } : {})
    });
  }

  const shownError = fieldError || error;
  return (
    <form className="studio-form studio-dialog-form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
      {!editing ? (
        <label>{t('podcast')}
          <select required value={podcastId} onChange={(e) => setPodcastId(e.target.value)}>
            {podcasts.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
      ) : null}
      <label>{t('episodeTitle')}
        <input
          autoFocus required maxLength={300} value={title}
          onChange={(e) => { setTitle(e.target.value); if (!slugTouched && !editing) setSlug(slugify(e.target.value)); }}
        />
      </label>
      {!editing ? (
        <label>{t('slug')}
          <input
            dir="ltr" maxLength={320} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} aria-describedby="studio-slug-hint"
            onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }}
          />
          <small id="studio-slug-hint" className="studio-field-hint">{t('slugHint')}</small>
        </label>
      ) : null}
      <label>{t('episodeSubtitle')}<input maxLength={300} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></label>
      <label>{t('fieldDescription')}
        <textarea rows={5} maxLength={20000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label>{t('fieldAuthor')}<input maxLength={180} value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
      <label>{t('fieldWebsite')}<input type="url" dir="ltr" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} /></label>
      <div className="studio-grid-two">
        <label>{t('episodeType')}<select value={episodeType} onChange={(e) => setEpisodeType(e.target.value as 'FULL'|'TRAILER'|'BONUS')}><option value="FULL">Full</option><option value="TRAILER">Trailer</option><option value="BONUS">Bonus</option></select></label>
        <label>{t('seasonNumber')}<input type="number" min={1} value={seasonNumber} onChange={(e) => setSeasonNumber(e.target.value)} /></label>
        <label>{t('episodeNumber')}<input type="number" min={1} value={episodeNumber} onChange={(e) => setEpisodeNumber(e.target.value)} /></label>
      </div>
      <label>{t('audioURLOptional')}
        <input dir="ltr" type="url" inputMode="url" placeholder="https://…" value={audioUrl} onChange={(e) => { setAudioUrl(e.target.value); setProbe({ state: 'idle' }); }} />
      </label>
      {editing ? (
        <label>{t('uploadAudio')}
          <input type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-wav,audio/ogg,audio/flac" disabled={uploading || busy} onChange={(e) => { const file=e.target.files?.[0]; if(file) void uploadMedia(file,'episode-audio'); e.currentTarget.value=''; }} />
        </label>
      ) : null}
      {multipartSession ? <button type="button" className="ui-button ui-button--secondary ui-button--md" onClick={() => void cancelMultipart()}>{t('cancelUpload')}</button> : null}
      {editing && audioUrl ? <button type="button" className="ui-button ui-button--secondary ui-button--md" disabled={uploading || busy} onClick={() => void removeMedia('audio')}>{t('removeAudio')}</button> : null}
      <div className="studio-check-row">
        <button type="button" className="ui-button ui-button--secondary ui-button--md" disabled={!audioUrl.trim() || probe.state === 'checking'} onClick={() => void checkAudio()}>
          {probe.state === 'checking' ? t('checking') : t('checkAudio')}
        </button>
        <span role="status" className={`studio-field-hint${probe.state === 'fail' ? ' is-error' : ''}`}>
          {probe.state === 'ok' ? t('audioOk', { duration: probe.duration ? formatClock(probe.duration) : '—' }) : null}
          {probe.state === 'fail' ? t('audioFail') : null}
        </span>
      </div>
      <label>{t('fieldArtworkUrl')}
        <input dir="ltr" type="url" inputMode="url" placeholder="https://…" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
      </label>
      {editing ? (
        <label>{t('uploadEpisodeCover')}
          <PodcastArtwork src={imageUrl} source="episode" className="studio-cover-preview" fallback={null} />
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy} onChange={(e) => { const file=e.target.files?.[0]; if(file) void uploadMedia(file,'episode-cover'); e.currentTarget.value=''; }} />
          {uploading ? <small className="studio-field-hint">{t('uploadProgress', { progress: uploadProgress })}</small> : null}
        </label>
      ) : null}
      {editing && imageUrl ? <button type="button" className="ui-button ui-button--secondary ui-button--md" disabled={uploading || busy} onClick={() => void removeMedia('cover')}>{t('removeEpisodeCover')}</button> : null}
      {!editing ? (
        <label className="studio-check">
          <input type="checkbox" checked={explicit} onChange={(e) => setExplicit(e.target.checked)} /> {t('fieldExplicit')}
        </label>
      ) : <label className="studio-check"><input type="checkbox" checked={explicit} onChange={(e) => setExplicit(e.target.checked)} /> {t('fieldExplicit')}</label>}
      <label>{t('publicationStatus')}<select value={publishMode} onChange={(e) => setPublishMode(e.target.value as 'DRAFT'|'PUBLISHED'|'SCHEDULED')}><option value="DRAFT">{t('statusDraft')}</option><option value="PUBLISHED">{t('publish')}</option><option value="SCHEDULED">{t('scheduleEpisode')}</option></select></label>
      {publishMode === 'SCHEDULED' ? <label>{t('scheduledAt')}<input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} /></label> : null}
      {shownError ? <p className="listener-error" role="alert">{shownError}</p> : null}
      <div className="profile-editor-actions">
        <button type="button" className="ui-button ui-button--secondary ui-button--md" disabled={busy} onClick={onClose}>{t('cancel')}</button>
        <button type="submit" className="ui-button ui-button--primary ui-button--md" disabled={busy || !title.trim() || (!editing && !podcastId)}>{busy ? '…' : (editing ? t('save') : t('saveDraft'))}</button>
      </div>
    </form>
  );
}
