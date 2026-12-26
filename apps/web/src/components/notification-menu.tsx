'use client';

import Link from 'next/link';

import { Bell } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { SocialNotifications } from '@/components/social-notifications';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';

export function NotificationMenu({ locale }: { locale: 'en' | 'fa' }) {
  const t = useTranslations('notificationMenu');
  
  const user = useAuthStore((state) => state.user);
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!user) return;
    let active = true;
    const refresh = () => authenticatedRequest<{ count: number }>('/notifications/unread-count').then((result) => { if (active) setCount(result.count); }).catch(() => { if (active) setCount(0); });
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [user?.id]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;

  return (
    <div className="popover-wrap" ref={ref}>
      <button
        type="button"
        className="icon-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t('notifications')}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={18} />
        {count > 0 ? <span className="badge-count">{count > 9 ? '9+' : count}</span> : null}
      </button>
      {open ? (
        <div className="popover-panel" id={panelId} role="dialog" aria-label={t('notifications')}>
          <SocialNotifications locale={locale} onReadOne={() => setCount(value => Math.max(0, value - 1))} onReadAll={() => setCount(0)} /><Link className="listener-secondary-action" href={`/${locale}/settings/notifications`}>{t('notificationSettings')}</Link>
        </div>
      ) : null}
    </div>
  );
}
