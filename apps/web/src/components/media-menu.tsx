'use client';

import { MoreHorizontal } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

export function MediaMenu({

  items
}: {
  locale: 'en' | 'fa';
  items: { label: string; onSelect: () => void }[];
}) {
  const t = useTranslations('mediaMenu');
  
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [panelPosition, setPanelPosition] = useState({ top: 12, left: 12 });
  const panelRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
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

  return (
    <div className="media-menu" ref={ref}>
      <button
        type="button"
        className="card-action"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t('moreActions')}
        ref={triggerRef}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!open) {
            const rect = triggerRef.current?.getBoundingClientRect();
            if (rect) {
              const width = Math.min(220, window.innerWidth - 24);
              const height = Math.min(items.length * 44 + 12, 300);
              const below = rect.bottom + 8 + height <= window.innerHeight - 12;
              setPanelPosition({ top: below ? rect.bottom + 8 : Math.max(12, rect.top - height - 8), left: Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width)) });
            }
          }
          setOpen((value) => !value);
        }}
      >
        <MoreHorizontal size={18} />
      </button>
      {open && typeof document !== 'undefined' ? createPortal((
        <div ref={panelRef} className="media-menu__list" role="menu" id={menuId} style={{ top: panelPosition.top, left: panelPosition.left }}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                item.onSelect();
                setOpen(false);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ), document.body) : null}
    </div>
  );
}
