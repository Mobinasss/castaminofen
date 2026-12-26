import 'reflect-metadata';
import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { DiscoverySourceType } from '../src/generated/prisma/enums';
import feeds from '../../worker/src/data/rss-sources.json';

dotenv.config({ path: resolve(process.cwd(), '../../.env') });

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const terms = [
      'پادکست', 'فارسی', 'داستان', 'تاریخ', 'علم', 'تکنولوژی', 'کتاب',
      'روانشناسی', 'اقتصاد', 'فرهنگ', 'موسیقی', 'آموزش', 'فلسفه', 'هنر',
      'سلامت', 'کسب و کار'
    ];
    await prisma.discoverySource.upsert({
      where: { key: 'apple-podcasts' },
      create: {
        key: 'apple-podcasts',
        name: 'Apple Podcasts',
        providerType: DiscoverySourceType.APPLE_PODCASTS,
        enabled: process.env.APPLE_PODCASTS_DISCOVERY_ENABLED !== 'false',
        configuration: { terms, country: 'US', limit: 50, maxPages: 3 } as never
      },
      update: {
        name: 'Apple Podcasts',
        providerType: DiscoverySourceType.APPLE_PODCASTS,
        configuration: { terms, country: 'US', limit: 50, maxPages: 3 } as never
      }
    });
    const shenotoSearchUrlTemplate = process.env.SHENOTO_DISCOVERY_SEARCH_URL_TEMPLATE?.trim();
    const shenotoChannelUrls = (process.env.SHENOTO_DISCOVERY_CHANNEL_URLS ?? '').split(',').map((url) => url.trim()).filter(Boolean);
    const shenotoConfiguration = {
      terms: ['پادکست', 'فارسی', 'داستان', 'تاریخ', 'علم', 'تکنولوژی', 'کتاب'],
      limit: 50,
      maxPages: 3,
      ...(shenotoSearchUrlTemplate ? { searchUrlTemplate: shenotoSearchUrlTemplate } : {}),
      channelUrls: shenotoChannelUrls
    };
    await prisma.discoverySource.upsert({
      where: { key: 'shenoto' },
      create: {
        key: 'shenoto',
        name: 'Shenoto',
        providerType: DiscoverySourceType.SHENOTO,
        enabled: process.env.SHENOTO_DISCOVERY_ENABLED !== 'false',
        configuration: shenotoConfiguration as never
      },
      update: {
        name: 'Shenoto',
        providerType: DiscoverySourceType.SHENOTO,
        configuration: shenotoConfiguration as never
      }
    });
    const dotcastCatalogUrls = (process.env.DOTCAST_DISCOVERY_CATALOG_URLS ?? 'https://api.dotcast.org/')
      .split(',').map((url) => url.trim()).filter(Boolean);
    const dotcastPodcastUrls = (process.env.DOTCAST_DISCOVERY_PODCAST_URLS ?? '')
      .split(',').map((url) => url.trim()).filter(Boolean);
    const dotcastSearchUrlTemplate = process.env.DOTCAST_DISCOVERY_SEARCH_URL_TEMPLATE?.trim();
    const dotcastConfiguration = {
      terms: ['پادکست', 'فارسی'],
      limit: 50,
      maxPages: 2,
      catalogUrls: dotcastCatalogUrls,
      podcastUrls: dotcastPodcastUrls,
      ...(dotcastSearchUrlTemplate ? { searchUrlTemplate: dotcastSearchUrlTemplate } : {})
    };
    await prisma.discoverySource.upsert({
      where: { key: 'dotcast' },
      create: {
        key: 'dotcast',
        name: 'Dotcast',
        providerType: DiscoverySourceType.DOTCAST,
        enabled: process.env.DOTCAST_DISCOVERY_ENABLED !== 'false',
        configuration: dotcastConfiguration as never
      },
      update: {
        name: 'Dotcast',
        providerType: DiscoverySourceType.DOTCAST,
        configuration: dotcastConfiguration as never
      }
    });
    await prisma.discoverySource.upsert({
      where: { key: 'podcast-index' },
      create: {
        key: 'podcast-index',
        name: 'Podcast Index',
        providerType: DiscoverySourceType.PODCAST_INDEX,
        enabled: process.env.PODCAST_INDEX_DISCOVERY_ENABLED === 'true',
        configuration: { terms, limit: 100 } as never
      },
      update: {
        name: 'Podcast Index',
        providerType: DiscoverySourceType.PODCAST_INDEX,
        configuration: { terms, limit: 100 } as never
      }
    });
    const seedFeeds = (feeds as Array<{ url: string; canonicalUrl: string }>).filter((item) => item.url && item.canonicalUrl).map((item) => item.url);
    await prisma.discoverySource.upsert({
      where: { key: 'seed-rss' },
      create: {
        key: 'seed-rss',
        name: 'Existing RSS sources',
        providerType: DiscoverySourceType.SEED_RSS,
        enabled: true,
        configuration: { terms: ['seed'], feeds: seedFeeds, limit: 50 } as never
      },
      update: {
        name: 'Existing RSS sources',
        providerType: DiscoverySourceType.SEED_RSS,
        configuration: { terms: ['seed'], feeds: seedFeeds, limit: 50 } as never
      }
    });
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Discovery source seed failed'}\n`);
  process.exitCode = 1;
});
