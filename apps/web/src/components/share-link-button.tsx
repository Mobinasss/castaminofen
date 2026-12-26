'use client';

import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function ShareLinkButton({ title }: { title: string; locale: 'fa' | 'en' }) {
  const t = useTranslations('shareLinkButton');
  const [copied, setCopied] = useState(false);
  
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2200); }
      else window.prompt(t('copyLink'), url);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2200); }
      catch { window.prompt(t('copyLink'), url); }
    }
  }
  return <button type="button" className="listener-action" onClick={() => void share()}>{copied ? <Check size={16} /> : <Share2 size={16} />}{copied ? (t('linkCopied')) : (t('sharePlaylist'))}</button>;
}
