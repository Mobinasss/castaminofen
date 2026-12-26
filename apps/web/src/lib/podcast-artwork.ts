const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

export function resolveArtworkUrl(value?: string | null): string | null {
  const input = value?.trim();
  if (!input || /\s/.test(input)) return null;
  if (/^https?:\/\//i.test(input)) {
    try {
      const url = new URL(input);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
    } catch {
      return null;
    }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(input)) return null;
  try {
    if (/^https?:\/\//i.test(API_BASE)) {
      const api = new URL(API_BASE);
      return input.startsWith('/')
        ? new URL(input, api.origin).toString()
        : new URL(input, `${API_BASE}/`).toString();
    }
    return input.startsWith('/') ? input : `${API_BASE}/${input.replace(/^\/+/, '')}`;
  } catch {
    return null;
  }
}
