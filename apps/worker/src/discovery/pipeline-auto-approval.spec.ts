import { beforeEach, describe, expect, it, vi } from 'vitest';

const resolveFeedMock = vi.hoisted(() => vi.fn());
const detectDuplicateMock = vi.hoisted(() => vi.fn());

vi.mock('./rss-resolver', () => ({
  resolveFeed: resolveFeedMock,
  normalizeFeedUrl: (value: string) => value
}));
vi.mock('./duplicate-detection', () => ({ detectDuplicate: detectDuplicateMock }));

import { processCandidate } from './pipeline';

const source = {
  id: 'source-1',
  key: 'apple-podcasts',
  name: 'Apple',
  providerType: 'APPLE_PODCASTS',
  enabled: true,
  configuration: {}
} as never;
const candidate = {
  externalId: '123',
  title: 'Daily science',
  provider: 'apple-podcasts',
  feedUrl: 'https://example.com/feed.xml'
};

function poolWithCandidate(status: 'DISCOVERED' | 'FAILED' = 'DISCOVERED') {
  const client = { query: vi.fn().mockResolvedValue({ rows: [] }), release: vi.fn() };
  const query = vi.fn()
    .mockResolvedValueOnce({ rows: [{ id: 'candidate-1', status }] })
    .mockResolvedValue({ rows: [] });
  return { pool: { connect: vi.fn().mockResolvedValue(client), query } as never, query };
}

describe('discovery automatic approval', () => {
  beforeEach(() => {
    resolveFeedMock.mockReset();
    detectDuplicateMock.mockReset();
    detectDuplicateMock.mockResolvedValue(null);
  });

  it('auto-approves only a valid RSS feed with strong Persian evidence', async () => {
    resolveFeedMock.mockResolvedValue({
      feedUrl: 'https://example.com/feed.xml',
      canonicalFeedUrl: 'https://example.com/feed.xml',
      title: 'Daily science',
      description: 'پادکست فارسی درباره علم و تکنولوژی',
      language: 'fa',
      episodeSamples: [{ title: 'موضوع پادکست' }]
    });
    const { pool, query } = poolWithCandidate();
    const queue = { add: vi.fn().mockResolvedValue(undefined) };
    await expect(processCandidate(pool, queue as never, source, 'run-1', candidate)).resolves.toBe('approved');
    expect(queue.add).toHaveBeenCalledWith('sync-feed', expect.objectContaining({ candidateId: 'candidate-1' }), expect.any(Object));
    const finalUpdate = query.mock.calls.find((call) => String(call[0]).includes('"status"=$13'));
    expect(finalUpdate?.[1]?.[12]).toBe('APPROVED');
  });

  it('marks invalid RSS as failed and never queues it', async () => {
    resolveFeedMock.mockRejectedValue(new Error('Invalid RSS'));
    const { pool, query } = poolWithCandidate();
    const queue = { add: vi.fn().mockResolvedValue(undefined) };
    await expect(processCandidate(pool, queue as never, source, 'run-1', candidate)).resolves.toBe('failed');
    expect(queue.add).not.toHaveBeenCalled();
    expect(query.mock.calls.some((call) => String(call[0]).includes("status='FAILED'"))).toBe(true);
  });
});
