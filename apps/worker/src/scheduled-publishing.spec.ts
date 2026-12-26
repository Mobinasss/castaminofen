import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { processScheduledEpisodes } from './scheduled-publishing';

describe('scheduled publishing', () => {
  it('publishes due episodes atomically and recounts parent podcasts', async () => {
    const queries:string[] = [];
    const client = {
      query: vi.fn(async (sql:string) => {
        queries.push(sql);
        if (sql.includes('SELECT e."id"')) return { rows:[{id:'ep1',podcastId:'pod1'}] };
        if (sql.includes('UPDATE "episodes"')) return { rowCount:1 };
        return { rows:[],rowCount:1 };
      }),
      release: vi.fn()
    };
    const pool = { connect:vi.fn(async()=>client) } as unknown as Pool;
    await expect(processScheduledEpisodes(pool)).resolves.toEqual({published:1});
    expect(queries).toContain('BEGIN');
    expect(queries).toContain('COMMIT');
    expect(queries.some(sql=>sql.includes('FOR UPDATE OF e SKIP LOCKED'))).toBe(true);
    expect(queries.some(sql=>sql.includes('"totalEpisodes"'))).toBe(true);
    expect(queries.some(sql =>
      sql.includes('p."status"=\'PUBLISHED\'') &&
      sql.includes('p."visibility"=\'PUBLIC\'') &&
      sql.includes('p."deletedAt" IS NULL')
    )).toBe(true);
    expect(queries.some(sql=>sql.includes("'SCHEDULED'"))).toBe(true);
  });

  it('rolls back and releases the client when publishing fails', async () => {
    const client = {
      query: vi.fn(async (sql:string) => {
        if (sql === 'BEGIN') return {rows:[]};
        if (sql.includes('SELECT e."id"')) throw new Error('database unavailable');
        if (sql === 'ROLLBACK') return {rows:[]};
        return {rows:[]};
      }),
      release:vi.fn()
    };
    const pool = {connect:vi.fn(async()=>client)} as unknown as Pool;
    await expect(processScheduledEpisodes(pool)).rejects.toThrow('database unavailable');
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('is a no-op when no episode is due', async () => {
    const client = {
      query: vi.fn(async (sql:string) => sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK'
        ? {rows:[]}
        : sql.includes('SELECT e."id"') ? {rows:[]} : {rows:[],rowCount:0}),
      release: vi.fn()
    };
    const pool = {connect:vi.fn(async()=>client)} as unknown as Pool;
    await expect(processScheduledEpisodes(pool)).resolves.toEqual({published:0});
    expect(client.query).not.toHaveBeenCalledWith(expect.stringContaining('UPDATE "podcasts"'), expect.anything());
  });
});
