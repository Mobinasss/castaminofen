export function formatDuration(seconds: number | null | undefined, locale: string): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const fa = locale === 'fa';
  if (hours > 0) {
    return fa ? `${hours.toLocaleString('fa-IR')} ساعت ${minutes.toLocaleString('fa-IR')} دقیقه` : `${hours} hr ${minutes} min`;
  }
  return fa ? `${totalMinutes.toLocaleString('fa-IR')} دقیقه` : `${totalMinutes} min`;
}

export function formatDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(locale === 'fa' ? 'fa-IR' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatCount(value: number, locale: string): string {
  return value.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US');
}
