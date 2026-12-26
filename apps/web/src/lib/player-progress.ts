/**
 * محاسبات مستقل وضعیت شنیدن؛ این توابع از جهش زمان ناشی از Seek به‌عنوان
 * زمان واقعی شنیدن جلوگیری می‌کنند و موقعیت قسمت تکمیل‌شده را بازیابی نمی‌کنند.
 */
export type ListeningProgressSnapshot = {
  positionSeconds: number;
  durationSeconds?: number | null;
  completedAt?: string | Date | null;
};

export function getContinuousListenDelta(
  previousSeconds: number | undefined,
  currentSeconds: number,
  maximumGapSeconds = 30
): number {
  if (previousSeconds === undefined || !Number.isFinite(previousSeconds) || !Number.isFinite(currentSeconds)) return 0;
  const delta = currentSeconds - previousSeconds;
  // پرش رو به جلو/عقب، تغییر Track و وقفه‌های طولانی نباید شنیدن واقعی محسوب شوند.
  return delta > 0 && delta <= maximumGapSeconds ? delta : 0;
}

export function getResumePosition(progress: ListeningProgressSnapshot | null, fallbackDuration?: number | null): number {
  if (!progress || progress.completedAt) return 0;
  const position = Number.isFinite(progress.positionSeconds) ? Math.max(0, progress.positionSeconds) : 0;
  const duration = progress.durationSeconds ?? fallbackDuration ?? null;
  if (duration !== null && Number.isFinite(duration) && duration > 0 && position >= Math.max(0, duration - 15)) return 0;
  return position;
}
