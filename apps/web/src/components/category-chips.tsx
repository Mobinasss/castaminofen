'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

type Chip = { id: string; label: string; href: string; selected?: boolean };

/** نوار دسته‌بندی واکنش‌گرا با اسکرول مخفی و کنترل‌های قابل‌دسترسی */
export function CategoryChips({ items, label, previousLabel = 'Scroll categories backward', nextLabel = 'Scroll categories forward' }: { items: Chip[]; label: string; previousLabel?: string; nextLabel?: string }) {
  const railRef = useRef<HTMLElement>(null);
  const move = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const amount = Math.max(220, Math.round(rail.clientWidth * 0.72));
    const rtl = getComputedStyle(rail).direction === 'rtl';
    rail.scrollBy({ left: amount * direction * (rtl ? -1 : 1), behavior: 'smooth' });
  };

  return (
    <div className="category-chips-shell" role="group" aria-label={label}>
      <button className="category-chips-arrow category-chips-arrow--start" type="button" aria-label={previousLabel} onClick={() => move(-1)}><ChevronLeft size={18}/></button>
      <nav className="category-chips" ref={railRef} tabIndex={0} aria-label={label}>
        {items.map((item) => <Link key={item.id} href={item.href} className={item.selected ? 'selected' : undefined} aria-current={item.selected ? 'page' : undefined}>{item.label}</Link>)}
      </nav>
      <button className="category-chips-arrow category-chips-arrow--end" type="button" aria-label={nextLabel} onClick={() => move(1)}><ChevronRight size={18}/></button>
    </div>
  );
}
