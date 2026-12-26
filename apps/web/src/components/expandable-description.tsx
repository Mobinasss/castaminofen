'use client';

import { useEffect, useRef, useState } from 'react';

export function ExpandableDescription({ text, locale, className = '' }: { text: string; locale: 'fa' | 'en'; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(true);
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => {
    const node = paragraphRef.current;
    if (node) setCanExpand(node.scrollHeight > node.clientHeight + 2);
  }, [text]);
  if (!text.trim()) return null;

  return <div className={`expandable-description ${expanded ? 'is-expanded' : ''} ${className}`.trim()}>
    <p ref={paragraphRef}>{text}</p>
    {canExpand ? <button type="button" className="expandable-description__toggle" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      {expanded ? (locale === 'fa' ? 'نمایش کمتر' : 'Show less') : (locale === 'fa' ? 'توضیحات کامل' : 'Read more')}
    </button> : null}
  </div>;
}
