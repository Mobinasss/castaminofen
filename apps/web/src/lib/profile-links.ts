const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;

export function extractProfileLinks(bio: string | null | undefined): string[] {
  if (!bio) return [];
  const matches = bio.match(URL_PATTERN) ?? [];
  return [...new Set(matches.map((item) => item.replace(/[.,)]+$/, '')))];
}
