const API = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

export type CatalogPodcast = {
  id: string;
  title: string;
  slug: string;
  description?: string | null | undefined;
  language?: string | undefined;
  author?: string | null | undefined;
  coverImageUrl?: string | null | undefined;
  totalEpisodes: number;
  categories?: { category: { name: string; slug: string } }[];
};

export type CatalogEpisode = {
  id: string;
  title: string;
  slug?: string | undefined;
  durationSeconds?: number | null | undefined;
  imageUrl?: string | null | undefined;
  publishedAt?: string | null | undefined;
  podcast: { title: string; slug: string; coverImageUrl?: string | null | undefined; author?: string | null | undefined };
};

export type HomeHeroSettings = {
  mode: 'billboard' | 'classic';
  autoRotate: boolean;
  billboardIntervalMs: number;
  featuredPodcastIds: string[];
  classicSlideCount: number;
  classicIntervalMs: number;
  classicSelectedPodcastSlug: string;
};

export type HomeHeroResponse = {
  settings: HomeHeroSettings;
  popularPodcasts: CatalogPodcast[];
  sponsoredPodcasts: CatalogPodcast[];
  classicSelectedPodcast: CatalogPodcast | null;
};

export const DEFAULT_HOME_HERO: HomeHeroResponse = {
  settings: {
    // اگر API در دسترس نبود، تجربه قبلی صفحه اصلی حفظ شود.
    mode: 'classic', autoRotate: true, billboardIntervalMs: 6500,
    featuredPodcastIds: [], classicSlideCount: 8, classicIntervalMs: 6500,
    classicSelectedPodcastSlug: ''
  },
  popularPodcasts: [],
  sponsoredPodcasts: [],
  classicSelectedPodcast: null
};

export type CatalogCategory = { id: string; name: string; slug: string };

export type CatalogPlaylist = {
  id: string;
  title: string;
  slug: string;
  _count: { items: number };
  user: { profile: { displayName: string } | null };
};

export async function catalogGet<T>(path: string, fallback: T, revalidateSeconds = 15): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, revalidateSeconds <= 0 ? { cache: 'no-store' } : { next: { revalidate: revalidateSeconds } });
  } catch (error) {
    // The public home page must remain renderable while the API is starting,
    // temporarily unavailable, or unreachable from the web container.
    console.warn(`[catalog] GET ${path} unavailable; using the page fallback. API=${API}`, error);
    return fallback;
  }
  if (!response.ok) {
    console.warn(`[catalog] GET ${path} returned ${response.status}; using the page fallback.`);
    return fallback;
  }
  try {
    const body = await response.json() as { data?: T } | null;
    if (!body || !Object.prototype.hasOwnProperty.call(body, 'data')) {
      console.warn(`[catalog] GET ${path} returned an unexpected response envelope; using the page fallback.`);
      return fallback;
    }
    return body.data ?? fallback;
  } catch (error) {
    console.warn(`[catalog] GET ${path} returned invalid JSON; using the page fallback.`, error);
    return fallback;
  }
}
