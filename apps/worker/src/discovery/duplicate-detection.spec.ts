import { describe, expect, it, vi } from 'vitest';
import { detectDuplicate } from './duplicate-detection';

describe('detectDuplicate', () => {
  it('quotes the camel-case deletedAt column in metadata queries', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ key: 'apple-podcasts' }] })
      .mockResolvedValueOnce({ rows: [] });
    const pool = { query } as never;

    await detectDuplicate(pool, 'candidate-1', {
      externalId: '',
      title: 'A Persian podcast',
      provider: 'apple-podcasts'
    });

    const metadataSql = query.mock.calls[1]?.[0] as string;
    expect(metadataSql).toContain('WHERE "deletedAt" IS NULL');
    expect(metadataSql).not.toContain('WHERE deletedAt IS NULL');
  });
});
