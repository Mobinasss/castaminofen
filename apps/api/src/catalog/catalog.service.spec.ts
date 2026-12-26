import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { CatalogService, validatePodcastRssXml } from './catalog.service';
import { AvatarStorageService } from '../social/avatar-storage.service';

describe('CatalogService home Hero', () => {
  it('ranks home billboard podcasts by actual listening time without substituting editorial picks', async () => {
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ podcastId: 'pod-2' }, { podcastId: 'pod-1' }]),
      podcast: { findMany: vi.fn().mockResolvedValue([
        { id: 'pod-1', title: 'First', slug: 'first' },
        { id: 'pod-2', title: 'Second', slug: 'second' }
      ]) }
    };
    const service = new CatalogService(prisma as never);
    const result = await service.mostListenedPodcasts(10);
    expect(result.map((item) => item.id)).toEqual(['pod-2', 'pod-1']);
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
    expect(prisma.podcast.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null }) }));
  });

  it('sanitizes Hero settings and preserves the configured sponsored-podcast order', async () => {
    const prisma = {
      platformSetting: { findUnique: vi.fn().mockResolvedValue({ value: { mode: 'classic', autoRotate: false, billboardIntervalMs: 99999, featuredPodcastIds: ['pod-2', 'pod-1', 'pod-2'], classicSlideCount: 30, classicIntervalMs: 1000 } }) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      podcast: { findMany: vi.fn().mockResolvedValue([
        { id: 'pod-1', title: 'First', slug: 'first' },
        { id: 'pod-2', title: 'Second', slug: 'second' }
      ]) }
    };
    const service = new CatalogService(prisma as never);
    const result = await service.homeHero();
    expect(result.settings).toMatchObject({ mode: 'classic', autoRotate: false, billboardIntervalMs: 20000, featuredPodcastIds: ['pod-2', 'pod-1'], classicSlideCount: 12, classicIntervalMs: 3000 });
    expect(result.sponsoredPodcasts.map((item) => item.id)).toEqual(['pod-2', 'pod-1']);
    expect(result.popularPodcasts).toEqual([]);
  });
});


describe('CatalogService section heading appearance settings', () => {
  it('returns a safe default and accepts only supported compact heading styles', async () => {
    const values: Record<string, unknown> = {
      'ui.sectionHeading': { style: 'glass' }
    };
    const prisma = {
      platformSetting: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) => ({ value: values[where.key] ?? {} }))
      }
    };
    const service = new CatalogService(prisma as never);
    await expect(service.uiNavigation()).resolves.toMatchObject({ sectionHeadingStyle: 'glass' });
    values['ui.sectionHeading'] = { style: 'unsupported-style' };
    await expect(service.uiNavigation()).resolves.toMatchObject({ sectionHeadingStyle: 'minimal' });
  });
});

describe('CatalogService online-user visibility', () => {
  it('defaults online-user visibility to off and skips its presence query', async () => {
    const accountSession = { findMany: vi.fn().mockResolvedValue([]) };
    const prisma = {
      platformSetting: { findUnique: vi.fn().mockResolvedValue(null) },
      accountSession,
      episodeDiscussion: { findMany: vi.fn().mockResolvedValue([]) }
    };
    const service = new CatalogService(prisma as never);
    vi.spyOn(service, 'mostListenedPodcasts').mockResolvedValue([]);
    vi.spyOn(service, 'latestEpisodes').mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 10, total: 0, pages: 0 }
    });

    const result = await service.pageSections();

    expect(result.settings.communityWidgets.onlineUsers.enabled).toBe(false);
    expect(result.communityWidgets.onlineUsers).toEqual([]);
    expect(accountSession.findMany.mock.calls.some(([query]) => 'revokedAt' in (query as object))).toBe(false);
  });
});

describe('CatalogService typography settings', () => {
  it('serves safe persisted desktop and mobile typography values with defaults', async () => {
    const prisma = {
      platformSetting: {
        findUnique: vi.fn().mockResolvedValue({
          value: { body: { desktop: 18, mobile: 15 }, input: { desktop: 14, mobile: 13 } }
        })
      }
    };
    const service = new CatalogService(prisma as never);

    await expect(service.typographySettings()).resolves.toMatchObject({
      body: { desktop: 18, mobile: 15 },
      input: { desktop: 14, mobile: 16 },
      heading1: { desktop: 44, mobile: 36 }
    });
  });
});


describe('CatalogService creator studio', () => {
  it('serializes Studio episode file sizes as numbers instead of BigInt', async () => {
    const prisma = {
      episode: {
        findMany: vi.fn().mockResolvedValue([{
          id:'ep1',podcastId:'pod1',title:'Episode',subtitle:null,slug:'episode',description:null,author:null,
          websiteUrl:null,episodeType:'FULL',episodeNumber:null,seasonNumber:null,audioUrl:'/audio.mp3',
          audioMimeType:'audio/mpeg',audioFileSize:BigInt(26_466_300),durationSeconds:300,imageUrl:null,
          status:'DRAFT',publishedAt:null,scheduledAt:null,isExplicit:false,createdAt:new Date(),
          updatedAt:new Date(),podcast:{title:'Podcast',slug:'podcast'}
        }])
      }
    };
    const service = new CatalogService(prisma as never);
    const rows = await service.listOrganizationEpisodes('org1');
    expect(prisma.episode.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ podcast: expect.objectContaining({ is: expect.objectContaining({ organizationId:'org1',deletedAt:null }) }) })
    }));
    expect(rows[0]?.audioFileSize).toBe(26_466_300);
    expect(typeof rows[0]?.audioFileSize).toBe('number');
    expect(() => JSON.stringify(rows)).not.toThrow();
  });

  it('returns an honest empty overview when an organization has no podcasts', async () => {
    const prisma = { podcast: { findMany: vi.fn().mockResolvedValue([]) } };
    const service = new CatalogService(prisma as never);
    await expect(service.studioOverview('org-empty')).resolves.toMatchObject({
      podcasts: 0,
      episodes: 0,
      listeningSeconds30d: 0,
      playbackEvents30d: 0,
      distinctListeners30d: 0,
      topEpisodes: [],
      metricsBasis: 'persisted_listening_history_sessions_30m_window'
    });
  });

  it('does not allow publishing an episode without an audio URL', async () => {
    const tx = {
      episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep1', podcastId: 'pod1', status: 'DRAFT', audioUrl: null }), update: vi.fn() },
      podcast: { update: vi.fn() }
    };
    const prisma = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
    const service = new CatalogService(prisma as never);
    await expect(service.updateEpisode('org1', 'ep1', { status: 'PUBLISHED' })).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.episode.update).not.toHaveBeenCalled();
  });

  it('rejects malformed RSS XML and accepts a closed RSS 2.0 document', () => {
    expect(validatePodcastRssXml('<?xml version="1.0"?><rss><channel>').valid).toBe(false);
    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>' +
      '<title>Test &amp; Test</title><link>https://example.com/podcast</link><description>Special &lt; characters</description>' +
      '<item><title>Episode]]&gt; &amp; one</title><guid isPermaLink="false">stable-guid</guid>' +
      '<pubDate>Thu, 17 Dec 2026 04:00:00 GMT</pubDate><enclosure url="https://example.com/audio.mp3" type="audio/mpeg" length="1234"/></item>' +
      '</channel></rss>';
    expect(validatePodcastRssXml(xml)).toMatchObject({valid:true,itemCount:1,errors:[]});
  });

  it('returns HTTP 416 for ranges outside the object and never buffers the full object', async () => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_PUBLIC_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    const fetchMock = vi.fn(async (_url:string|URL|Request, init?:RequestInit) => {
      if (init?.method === 'HEAD') return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'100'}});
      throw new Error('GET should not be called for an unsatisfiable range');
    });
    vi.stubGlobal('fetch',fetchMock);
    const storage = new AvatarStorageService({} as never);
    await expect(storage.readObject('podcasts/test/audio.mp3','bytes=200-300')).resolves.toMatchObject({
      status:416,
      contentRange:'bytes */100'
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['bytes=0-0', 0, 0],
    ['bytes=0-1023', 0, 1023],
    ['bytes=1024-', 1024, 2047],
    ['bytes=-1024', 1024, 2047],
  ])('returns a verified 206 stream for %s', async (range,start,end) => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_PUBLIC_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    const fetchMock = vi.fn(async (_url:string|URL|Request, init?:RequestInit) => {
      if (init?.method === 'HEAD') return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'2048'}});
      const stream = new ReadableStream({start(controller){controller.enqueue(new Uint8Array(end-start+1));controller.close();}});
      return new Response(stream,{status:206,headers:{'content-type':'audio/mpeg','content-length':String(end-start+1),'content-range':`bytes ${start}-${end}/2048`}});
    });
    vi.stubGlobal('fetch',fetchMock);
    const storage = new AvatarStorageService({} as never);
    const media = await storage.readObject('podcasts/test/audio.mp3',range);
    expect(media).toMatchObject({
      status:206,
      contentRange:`bytes ${start}-${end}/2048`,
      contentLength:String(end-start+1)
    });
    expect(media?.body).toBeTruthy();
  });

  it.each([
    ['bytes=3000-4000', 'bytes */2048'],
    ['bytes=bad', 'bytes */2048'],
    ['items=0-1', 'bytes */2048'],
  ])('returns HTTP 416 for %s', async (range,contentRange) => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    vi.stubGlobal('fetch',vi.fn(async (_url:string|URL|Request, init?:RequestInit) =>
      init?.method === 'HEAD'
        ? new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'2048'}})
        : new Response(null,{status:500})
    ));
    const storage = new AvatarStorageService({} as never);
    await expect(storage.readObject('podcasts/test/audio.mp3',range)).resolves.toMatchObject({
      status:416,
      contentRange
    });
  });

  it('returns 416 for ranges on an empty object', async () => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    vi.stubGlobal('fetch',vi.fn(async () => new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'0'}})));
    const storage = new AvatarStorageService({} as never);
    await expect(storage.readObject('podcasts/test/audio.mp3','bytes=0-0')).resolves.toMatchObject({
      status:416,
      contentRange:'bytes */0'
    });
  });

  it('does not impose the 15-second abort signal on an active upstream body', async () => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    vi.stubGlobal('fetch',vi.fn(async (_url:string|URL|Request, init?:RequestInit) => {
      if (init?.method === 'HEAD') return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'16'}});
      const stream = new ReadableStream({
        start(controller) {
          setTimeout(() => {
            controller.enqueue(new Uint8Array([1]));
            controller.close();
          }, 16000);
        }
      });
      return new Response(stream,{status:200,headers:{'content-type':'audio/mpeg','content-length':'16'}});
    }));
    const storage = new AvatarStorageService({} as never);
    const media = await storage.readObject('podcasts/test/long.mp3');
    expect(media?.status).toBe(200);
    expect(media?.body).toBeTruthy();
    const received = await new Promise<string>((resolve,reject) => {
      let bytes = 0;
      media?.body?.on('data',(chunk:Buffer) => { bytes += chunk.length; });
      media?.body?.on('end',() => resolve(String(bytes)));
      media?.body?.on('error',reject);
    });
    expect(received).toBe('1');
  }, 20000);

  it('cancels the upstream Web stream when the browser disconnects', async () => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    let cancelled = false;
    vi.stubGlobal('fetch',vi.fn(async (_url:string|URL|Request, init?:RequestInit) => {
      if (init?.method === 'HEAD') return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'4'}});
      const stream = new ReadableStream({
        cancel() { cancelled = true; },
        start(controller) { controller.enqueue(new Uint8Array([1,2,3,4])); }
      });
      return new Response(stream,{status:200,headers:{'content-type':'audio/mpeg','content-length':'4'}});
    }));
    const storage = new AvatarStorageService({} as never);
    const media = await storage.readObject('podcasts/test/disconnect.mp3');
    expect(media?.body).toBeTruthy();
    media?.body?.destroy();
    await new Promise(resolve => setTimeout(resolve,10));
    expect(cancelled).toBe(true);
  });

  it('rejects incorrect full-object upstream Content-Length', async () => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    vi.stubGlobal('fetch',vi.fn(async (_url:string|URL|Request, init?:RequestInit) => {
      if (init?.method === 'HEAD') return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'100'}});
      return new Response(new ReadableStream(),{status:200,headers:{'content-length':'99'}});
    }));
    const storage = new AvatarStorageService({} as never);
    await expect(storage.readObject('podcasts/test/wrong-length.mp3')).resolves.toBeNull();
  });

  it('rejects incorrect upstream Content-Range and Content-Length', async () => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    vi.stubGlobal('fetch',vi.fn(async (_url:string|URL|Request, init?:RequestInit) => {
      if (init?.method === 'HEAD') return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'100'}});
      return new Response(new ReadableStream(),{status:206,headers:{'content-range':'bytes 0-9/90','content-length':'10'}});
    }));
    const storage = new AvatarStorageService({} as never);
    await expect(storage.readObject('podcasts/test/wrong-range.mp3','bytes=0-9')).resolves.toBeNull();
  });

  it('returns storage errors instead of a buffered fallback', async () => {
    process.env.S3_ENDPOINT='http://localhost:9000';
    process.env.S3_BUCKET='audio-local';
    process.env.S3_ACCESS_KEY='test';
    process.env.S3_SECRET_KEY='test-secret';
    vi.stubGlobal('fetch',vi.fn(async (_url:string|URL|Request, init?:RequestInit) =>
      init?.method === 'HEAD'
        ? new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'100'}})
        : new Response(null,{status:503})
    ));
    const storage = new AvatarStorageService({} as never);
    await expect(storage.readObject('podcasts/test/storage-error.mp3')).resolves.toBeNull();
  });
});
