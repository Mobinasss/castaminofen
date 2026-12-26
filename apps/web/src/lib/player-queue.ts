export type RepeatMode = 'off' | 'one' | 'all';

export function resolveNextIndex(index: number, length: number, repeat: RepeatMode, fromEnded: boolean): number | null {
  if (length <= 0) return null;
  if (repeat === 'one' && fromEnded) return index;
  const next = index + 1;
  if (next < length) return next;
  if (repeat === 'all') return 0;
  return null;
}

export function resolvePrevIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return index <= 0 ? length - 1 : index - 1;
}

export function shuffleKeepingCurrent<T extends { id: string }>(queue: T[], currentId: string): T[] {
  const current = queue.find((item) => item.id === currentId);
  const rest = queue.filter((item) => item.id !== currentId);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = rest[i];
    rest[i] = rest[j]!;
    rest[j] = swap!;
  }
  return current ? [current, ...rest] : rest;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const mm = minutes.toString().padStart(2, '0');
  const ss = rest.toString().padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
