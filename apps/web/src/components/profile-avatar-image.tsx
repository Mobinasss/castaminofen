'use client';

import { useState } from 'react';

export function ProfileAvatarImage({ src, alt = '', width = 150, height = 150 }: { src: string; alt?: string; width?: number; height?: number }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return <img src={src} alt={alt} width={width} height={height} onError={() => setFailed(true)} />;
}
