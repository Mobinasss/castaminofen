'use client';

import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Headphones } from 'lucide-react';
import { resolveArtworkUrl } from '@/lib/podcast-artwork';

type ArtworkSource = 'podcast' | 'episode' | 'offline';

function shouldOptimizeArtwork(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && (
      parsed.hostname === 'assets.pippa.io' ||
      parsed.hostname === 'img.transistorcdn.com'
    );
  } catch {
    return false;
  }
}

export function PodcastArtwork({
  src,
  alt = '',
  className,
  loading,
  decoding,
  source,
  fallback
}: {
  src?: string | null | undefined;
  alt?: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  decoding?: 'async' | 'auto' | 'sync';
  source: ArtworkSource;
  fallback?: ReactNode;
}) {
  const resolved = resolveArtworkUrl(src);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (!resolved || failedUrl === resolved) {
    return fallback !== undefined ? fallback : (
      <span className="podcast-artwork-fallback" aria-hidden="true">
        <Headphones size={24} />
      </span>
    );
  }

  const handleError = () => {
    setFailedUrl(resolved);
    if (process.env.NODE_ENV === 'development') {
      console.warn('[podcast-artwork] image load failed', {
        url: resolved,
        source,
        error: 'load-failed',
        fallback: true
      });
    }
  };

  if (shouldOptimizeArtwork(resolved)) {
    return (
      <Image
        src={resolved}
        alt={alt}
        className={className}
        width={1400}
        height={1400}
        loading={loading}
        decoding={decoding}
        onError={handleError}
      />
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      className={className}
      loading={loading}
      decoding={decoding}
      onError={handleError}
    />
  );
}
