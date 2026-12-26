export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** ASCII slug from a title. Persian/Arabic text has no safe transliteration, so it yields ''. */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function fallbackSlug(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}`;
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Loads only the metadata of an audio URL in the browser.
 * Resolves to the duration in seconds (0 when unknown, e.g. a live stream) or null when it cannot be loaded.
 */
export function probeAudio(url: string, timeoutMs = 10000): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = new Audio();
    let finished = false;
    const finish = (value: number | null) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      audio.removeAttribute('src');
      audio.load();
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0);
    audio.onerror = () => finish(null);
    audio.src = url;
  });
}
