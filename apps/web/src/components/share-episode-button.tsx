'use client';

import { useState } from 'react';
import { Share2, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function ShareEpisodeButton({ title, compact = false }: { title: string; locale: 'fa' | 'en'; compact?: boolean }) {
  const t = useTranslations('shareEpisodeButton');
  const [copied, setCopied] = useState(false);
  
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, text: t('listenToOn', { title }), url });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2200); }
      else window.prompt(t('copyEpisodeLink'), url);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2200); }
      catch { window.prompt(t('copyEpisodeLink'), url); }
    }
  }
  const label = copied ? t('linkCopied') : t('share');
  return <button type="button" className={compact ? 'episode-header-icon-action' : 'listener-action'} aria-label={label} title={label} onClick={() => void share()}>{copied ? <Check size={16} /> : <Share2 size={16} />}{compact ? null : label}</button>;
}
