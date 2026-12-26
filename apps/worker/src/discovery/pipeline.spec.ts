import { beforeEach, describe, expect, it, vi } from 'vitest';

const resolveFeedMock = vi.hoisted(() => vi.fn());

vi.mock('./rss-resolver', () => ({
  resolveFeed: resolveFeedMock,
  normalizeFeedUrl: (value: string) => value
}));

import { processCandidate, recordObservation, upsertSourceRun, withCandidateLock } from './pipeline';

describe('discovery pipeline concurrency and retries', () => {
  beforeEach(() => {
    resolveFeedMock.mockReset();
    resolveFeedMock.mockRejectedValue(new Error('Invalid RSS'));
  });

  it('binds every discovered-podcast insert parameter exactly once', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }), release: vi.fn() };
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'candidate-1', status: 'DISCOVERED' }] })
      .mockResolvedValue({ rows: [] });
    const pool = { connect: vi.fn().mockResolvedValue(client), query };

    await processCandidate(
      pool as never,
      { add: vi.fn() } as never,
      { id: 'source-1', key: 'apple-podcasts', name: 'Apple', providerType: 'APPLE_PODCASTS', enabled: true, configuration: {} } as never,
      'run-1',
      {
        externalId: '123',
        title: 'Podcast',
        provider: 'apple-podcasts',
        feedUrl: 'https://example.com/feed.xml',
        externalUrl: 'https://podcasts.apple.com/podcast/123',
        language: 'en'
      }
    );

    const insertCall = query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO discovered_podcasts'));
    expect(insertCall).toBeDefined();
    const [sql, values] = insertCall as [string, unknown[]];
    const placeholders = Array.from(sql.matchAll(/\$(\d+)/g), (match) => Number(match[1]));
    expect(Math.max(...placeholders)).toBe(values.length);
    expect(values).toHaveLength(13);
    expect(values[7]).toBe('https://example.com/feed.xml');
  });

  it('upserts source-run state so retries do not violate the unique key', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: 'source-run-1' }] });
    await expect(upsertSourceRun({ query } as never, 'run-1', 'source-1')).resolves.toBe('source-run-1');
    const sql = query.mock.calls[0]?.[0] as string;
    expect(sql).toContain('ON CONFLICT ("discoveryRunId","sourceId")');
    expect(sql).toContain('status=\'RUNNING\'');
  });

  it('records candidate observations idempotently for concurrent runs', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    await recordObservation({ query } as never, 'run-1', 'candidate-1', 'APPROVED');
    const sql = query.mock.calls[0]?.[0] as string;
    expect(sql).toContain('ON CONFLICT ("discoveryRunId","candidateId")');
    expect(query.mock.calls[1]?.[0]).toContain('"candidatesFound"');
  });

  it('holds and releases a per-candidate advisory lock', async () => {
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
      release: vi.fn()
    };
    const pool = { connect: vi.fn().mockResolvedValue(client) };
    await expect(withCandidateLock(pool as never, 'candidate-key', async () => 'done')).resolves.toBe('done');
    expect(client.query.mock.calls[0]?.[0]).toContain('pg_advisory_lock');
    expect(client.query.mock.calls[1]?.[0]).toContain('pg_advisory_unlock');
    expect(client.release).toHaveBeenCalledOnce();
  });


  it('keeps Shenoto channels without a validated RSS feed in review instead of failing or importing them', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }), release: vi.fn() };
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'shenoto-candidate', status: 'DISCOVERED' }] })
      .mockResolvedValue({ rows: [] });
    const pool = { connect: vi.fn().mockResolvedValue(client), query };
    const result = await processCandidate(
      pool as never,
      { add: vi.fn() } as never,
      { id: 'shenoto-source', key: 'shenoto', name: 'Shenoto', providerType: 'SHENOTO', enabled: true, configuration: {} } as never,
      'run-shenoto',
      { externalId: 'channel-1', title: 'Channel without feed', provider: 'shenoto' }
    );
    expect(result).toBe('review');
    expect(query.mock.calls.some(([sql]) => String(sql).includes("status='REVIEW'"))).toBe(true);
    expect(query.mock.calls.some(([sql]) => String(sql).includes("status='FAILED'"))).toBe(false);
  });

  it('keeps Dotcast listings without a validated RSS feed in review', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }), release: vi.fn() };
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'dotcast-candidate', status: 'DISCOVERED' }] })
      .mockResolvedValue({ rows: [] });
    const pool = { connect: vi.fn().mockResolvedValue(client), query };
    const result = await processCandidate(
      pool as never,
      { add: vi.fn() } as never,
      { id: 'dotcast-source', key: 'dotcast', name: 'Dotcast', providerType: 'DOTCAST', enabled: true, configuration: {} } as never,
      'run-dotcast',
      { externalId: 'show-1', title: 'پادکست بدون فید', provider: 'dotcast', websiteUrl: 'https://dotcast.org/show-1/' }
    );
    expect(result).toBe('review');
    expect(query.mock.calls.some(([sql]) => String(sql).includes("status='REVIEW'"))).toBe(true);
    expect(query.mock.calls.some(([sql]) => String(sql).includes("status='FAILED'"))).toBe(false);
  });

  it('classifies Persian metadata for no-feed listings and overrides a conflicting English page locale', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }), release: vi.fn() };
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'dotcast-persian', status: 'DISCOVERED' }] })
      .mockResolvedValue({ rows: [] });
    const pool = { connect: vi.fn().mockResolvedValue(client), query };
    await processCandidate(
      pool as never,
      { add: vi.fn() } as never,
      { id: 'dotcast-source', key: 'dotcast', name: 'Dotcast', providerType: 'DOTCAST', enabled: true, configuration: {} } as never,
      'run-dotcast-language',
      { externalId: 'show-fa', title: 'پادکست ارور404 با صدای mohammad khedri',
        description: 'جایی که کتاب‌ها فقط خلاصه نمی‌شن، زنده می‌شن.', language: 'en', provider: 'dotcast' }
    );
    const reviewUpdate = query.mock.calls.find(([sql]) => String(sql).includes('"languageClassification"'));
    expect(reviewUpdate?.[0]).toContain('"languageEvidence"');
    expect(reviewUpdate?.[1]?.[2]).toBe('fa');
    expect(reviewUpdate?.[1]?.[4]).toBe('LIKELY_PERSIAN');
    const evidence = JSON.parse(String(reviewUpdate?.[1]?.[5])) as { signals?: { rssLanguage?: number } };
    expect(evidence.signals?.rssLanguage).toBe(0);
  });

  it('preserves terminal imported candidates during reruns', async () => {
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
      release: vi.fn()
    };
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'candidate-1', status: 'IMPORTED' }] })
      .mockResolvedValueOnce({ rows: [] });
    const pool = { connect: vi.fn().mockResolvedValue(client), query };
    const result = await processCandidate(
      pool as never,
      { add: vi.fn() } as never,
      { id: 'source-1', key: 'apple-podcasts', name: 'Apple', providerType: 'APPLE_PODCASTS', enabled: true, configuration: {} } as never,
      'run-2',
      { externalId: '123', title: 'Podcast', provider: 'apple-podcasts', feedUrl: 'https://example.com/feed.xml' }
    );
    expect(result).toBe('imported');
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[1]?.[0]).toContain('discovery_run_candidates');
    expect(query.mock.calls[2]?.[0]).toContain('"candidatesFound"');
  });
});
