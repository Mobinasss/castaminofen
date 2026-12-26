'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Dialog } from '@castaminofen/ui';
import { fallbackSlug, isHttpUrl, slugify, SLUG_RE } from '@/lib/studio-utils';
import { authenticatedRequest } from '@/lib/auth-api';
import { PodcastArtwork } from '@/components/podcast-artwork';

export type StudioPodcast = {
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  subtitle?: string | null;
  shortDescription?: string | null;
  author?: string | null;
  publisherName?: string | null;
  contactEmail?: string | null;
  copyrightNotice?: string | null;
  websiteUrl?: string | null;
  language?: string | null;
  coverImageUrl?: string | null;
};
export type PodcastCreate = { title: string; slug: string; language: string; subtitle?: string; description?: string; shortDescription?: string; author?: string; publisherName?: string; contactEmail?: string; copyrightNotice?: string; websiteUrl?: string; coverImageUrl?: string };
export type PodcastPatch = { title?: string; subtitle?: string; description?: string; shortDescription?: string; author?: string; publisherName?: string; contactEmail?: string; copyrightNotice?: string; websiteUrl?: string; language?: string; coverImageUrl?: string };

type Props = {
  open: boolean;
  mode: 'create' | 'edit';
  locale: 'fa' | 'en';
  organizationId: string;
  podcast?: StudioPodcast | null;
  busy: boolean;
  error: string;
  onClose: () => void;
  onCreate: (value: PodcastCreate) => void | Promise<void>;
  onPatch: (id: string, value: PodcastPatch) => void | Promise<void>;
};

export function StudioPodcastDialog(props: Props) {
  const t = useTranslations('creatorStudio');
  return (
    <Dialog
      open={props.open}
      title={props.mode === 'create' ? t('newPodcast') : t('editPodcast')}
      onClose={() => { if (!props.busy) props.onClose(); }}
    >
      {props.open ? <PodcastForm {...props} /> : null}
    </Dialog>
  );
}

function PodcastForm({ mode, locale, organizationId, podcast, busy, error, onClose, onCreate, onPatch }: Props) {
  const t = useTranslations('creatorStudio');
  const editing = mode === 'edit' && podcast;
  const [title, setTitle] = useState(podcast?.title ?? '');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState(podcast?.description ?? '');
  const [subtitle, setSubtitle] = useState(podcast?.subtitle ?? '');
  const [shortDescription, setShortDescription] = useState(podcast?.shortDescription ?? '');
  const [author, setAuthor] = useState(podcast?.author ?? '');
  const [publisherName, setPublisherName] = useState(podcast?.publisherName ?? '');
  const [contactEmail, setContactEmail] = useState(podcast?.contactEmail ?? '');
  const [copyrightNotice, setCopyrightNotice] = useState(podcast?.copyrightNotice ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(podcast?.websiteUrl ?? '');
  const [language, setLanguage] = useState(podcast?.language === 'en' || podcast?.language === 'fa' ? podcast.language : locale);
  const [cover, setCover] = useState(podcast?.coverImageUrl ?? '');
  const [fieldError, setFieldError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  function absoluteApiUrl(url: string) {
    if (/^https?:\/\//i.test(url)) return url;
    const api = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '');
    return `${api}${url}`;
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

  async function uploadCover(file: File) {
    if (!organizationId || !podcast?.id) { setFieldError(t('savePodcastBeforeCoverUpload')); return; }
    setFieldError('');
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setFieldError(t('coverValidation'));
      return;
    }
    const dimensions = await readImageDimensions(file);
    if (dimensions.width < 300 || dimensions.height < 300 || dimensions.width !== dimensions.height) {
      setFieldError(t('coverValidation'));
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const grant = await authenticatedRequest<{uploadUrl:string;fields:Record<string,string>;objectKey:string}>(
        `/organizations/${organizationId}/podcasts/${podcast?.id ?? ''}/media/upload-url`,
        { method:'POST', body:JSON.stringify({kind:'podcast-cover',contentType:file.type,size:file.size,width:dimensions.width,height:dimensions.height}) }
      );
      await new Promise<void>((resolve,reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', grant.uploadUrl);
        xhr.upload.onprogress = (event) => { if (event.lengthComputable) setUploadProgress(Math.round(event.loaded/event.total*100)); };
        xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Cover upload failed (${xhr.status})`));
        xhr.onerror = () => reject(new Error('Cover upload network error'));
        const form = new FormData();
        for (const [key,value] of Object.entries(grant.fields)) form.append(key,value);
        form.append('file',file);
        xhr.send(form);
      });
      const result = await authenticatedRequest<{publicUrl:string}>(
        `/organizations/${organizationId}/podcasts/${podcast?.id ?? ''}/media/confirm`,
        { method:'POST', body:JSON.stringify({objectKey:grant.objectKey,width:dimensions.width,height:dimensions.height}) }
      );
      setCover(absoluteApiUrl(result.publicUrl));
    } catch (e) {
      setFieldError(e instanceof Error ? e.message : t('coverUploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function removeCover() {
    if (!podcast?.id) return;
    setUploading(true);
    setFieldError('');
    try {
      await authenticatedRequest(`/organizations/${organizationId}/podcasts/${podcast.id}/media/podcast-cover`, { method:'DELETE' });
      setCover('');
    } catch (e) {
      setFieldError(e instanceof Error ? e.message : t('coverUploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFieldError('');
    const cleanTitle = title.trim();
    const cleanCover = cover.trim();
    if (!cleanTitle) return;
    if (cleanCover && !isHttpUrl(cleanCover)) { setFieldError(t('urlInvalid')); return; }
    if (editing) {
      const patch: PodcastPatch = {};
      if (cleanTitle !== podcast.title) patch.title = cleanTitle;
      if (subtitle !== (podcast.subtitle ?? '')) patch.subtitle = subtitle;
      if (description !== (podcast.description ?? '')) patch.description = description;
      if (shortDescription !== (podcast.shortDescription ?? '')) patch.shortDescription = shortDescription;
      if (author.trim() !== (podcast.author ?? '')) patch.author = author.trim();
      if (publisherName.trim() !== (podcast.publisherName ?? '')) patch.publisherName = publisherName.trim();
      if (contactEmail.trim() !== (podcast.contactEmail ?? '')) patch.contactEmail = contactEmail.trim();
      if (copyrightNotice !== (podcast.copyrightNotice ?? '')) patch.copyrightNotice = copyrightNotice;
      if (websiteUrl.trim() !== (podcast.websiteUrl ?? '')) patch.websiteUrl = websiteUrl.trim();
      if (language !== (podcast.language ?? '')) patch.language = language;
      if (cleanCover && cleanCover !== (podcast.coverImageUrl ?? '')) patch.coverImageUrl = cleanCover;
      if (!Object.keys(patch).length) { setFieldError(t('noChanges')); return; }
      await onPatch(podcast.id, patch);
      return;
    }
    const finalSlug = slug.trim() || slugify(cleanTitle) || fallbackSlug('podcast');
    if (!SLUG_RE.test(finalSlug)) { setFieldError(t('slugInvalid')); return; }
    await onCreate({
      title: cleanTitle,
      slug: finalSlug,
      language,
      ...(subtitle.trim() ? { subtitle: subtitle.trim() } : {}),
      ...(description.trim() ? { description } : {}),
      ...(shortDescription.trim() ? { shortDescription: shortDescription.trim() } : {}),
      ...(author.trim() ? { author: author.trim() } : {}),
      ...(publisherName.trim() ? { publisherName: publisherName.trim() } : {}),
      ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
      ...(copyrightNotice.trim() ? { copyrightNotice: copyrightNotice.trim() } : {}),
      ...(websiteUrl.trim() ? { websiteUrl: websiteUrl.trim() } : {}),
      ...(cleanCover ? { coverImageUrl: cleanCover } : {})
    });
  }

  const shownError = fieldError || error;
  return (
    <form className="studio-form studio-dialog-form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
      <label>{t('podcastTitle')}
        <input
          autoFocus required maxLength={180} value={title}
          onChange={(e) => { setTitle(e.target.value); if (!slugTouched && !editing) setSlug(slugify(e.target.value)); }}
        />
      </label>
      {!editing ? (
        <label>{t('slug')}
          <input dir="ltr" maxLength={200} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} aria-describedby="studio-pslug-hint" onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} />
          <small id="studio-pslug-hint" className="studio-field-hint">{t('slugHint')}</small>
        </label>
      ) : null}
      <label>{t('podcastSubtitle')}<input maxLength={300} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></label>
      <label>{t('fieldShortDescription')}<textarea rows={3} maxLength={500} value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} /></label>
      <label>{t('fieldDescription')}
        <textarea rows={5} maxLength={10000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label>{t('fieldAuthor')}
        <input maxLength={180} value={author} onChange={(e) => setAuthor(e.target.value)} />
      </label>
      <label>{t('fieldPublisher')}<input maxLength={180} value={publisherName} onChange={(e) => setPublisherName(e.target.value)} /></label>
      <label>{t('fieldContactEmail')}<input type="email" maxLength={320} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} /></label>
      <label>{t('fieldCopyright')}<input maxLength={500} value={copyrightNotice} onChange={(e) => setCopyrightNotice(e.target.value)} /></label>
      <label>{t('fieldWebsite')}<input type="url" dir="ltr" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} /></label>
      <label>{t('fieldLanguage')}
        <select value={language} onChange={(e) => setLanguage(e.target.value as 'fa' | 'en')}>
          <option value="fa">{t('langFa')}</option>
          <option value="en">{t('langEn')}</option>
        </select>
      </label>
      <label>{t('fieldCoverUrl')}
        <input dir="ltr" type="url" inputMode="url" placeholder="https://…" value={cover} onChange={(e) => setCover(e.target.value)} />
      </label>
      {editing ? (
        <label>{t('uploadCover')}
          <PodcastArtwork src={cover} source="podcast" className="studio-cover-preview" fallback={null} />
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy} onChange={(e) => { const file=e.target.files?.[0]; if(file) void uploadCover(file); e.currentTarget.value=''; }} />
          {uploading ? <small className="studio-field-hint">{t('uploadProgress', { progress: uploadProgress })}</small> : null}
          {cover ? <button type="button" className="ui-button ui-button--secondary ui-button--md" disabled={uploading || busy} onClick={() => void removeCover()}>{t('removeCover')}</button> : null}
        </label>
      ) : null}
      {shownError ? <p className="listener-error" role="alert">{shownError}</p> : null}
      <div className="profile-editor-actions">
        <button type="button" className="ui-button ui-button--secondary ui-button--md" disabled={busy} onClick={onClose}>{t('cancel')}</button>
        <button type="submit" className="ui-button ui-button--primary ui-button--md" disabled={busy || !title.trim()}>{busy ? '…' : (editing ? t('save') : t('createPodcast'))}</button>
      </div>
    </form>
  );
}
