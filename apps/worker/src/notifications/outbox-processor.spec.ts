import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { processNotificationOutboxBatch } from './outbox-processor';

type QueryResult = { rows: Array<Record<string, unknown>>; rowCount: number };
type QueryHandler = (sql: string, values?: unknown[]) => QueryResult | Promise<QueryResult>;

function createPool(handler: QueryHandler) {
  const query = vi.fn(async (sql: string, values?: unknown[]) => handler(sql, values));
  const release = vi.fn();
  const client = { query, release };
  const pool = { connect: vi.fn(async () => client) };
  return { pool: pool as unknown as Pool, query, release };
}

const event = {
  id: 'outbox-1',
  event_type: 'SOCIAL_NOTIFICATION',
  payload: {
    recipientId: 'recipient-1',
    actorId: 'actor-1',
    type: 'NEW_FOLLOWER',
    entityType: 'USER',
    entityId: 'actor-1',
  },
  dedupe_key: 'follow:recipient-1:actor-1',
  attempts: 0,
};

function successfulQueryHandler(preferenceRows: Array<Record<string, unknown>> = []): QueryHandler {
  return (sql) => {
    if (sql.includes('SELECT "id","eventType"')) return { rows: [event], rowCount: 1 };
    if (sql.includes('FROM "users"')) return { rows: [{ '?column?': 1 }], rowCount: 1 };
    if (sql.includes('FROM "user_notification_preferences"')) {
      return { rows: preferenceRows, rowCount: preferenceRows.length };
    }
    return { rows: [], rowCount: 1 };
  };
}

describe('notification outbox processor', () => {
  it('creates a notification when no preference row exists (default enabled)', async () => {
    const { pool, query, release } = createPool(successfulQueryHandler());

    await expect(processNotificationOutboxBatch(pool)).resolves.toBe(1);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "social_notifications"'),
      ['notif_outbox-1', 'recipient-1', 'actor-1', 'NEW_FOLLOWER', 'USER', 'actor-1', event.dedupe_key],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("SET \"status\"='PROCESSED'"),
      ['outbox-1'],
    );
    expect(release).toHaveBeenCalledOnce();
  });

  it('does not create a notification when the matching preference is disabled', async () => {
    const { pool, query } = createPool(successfulQueryHandler([{ enabled: false }]));

    await expect(processNotificationOutboxBatch(pool)).resolves.toBe(1);

    expect(query.mock.calls.some(([sql]) => sql.includes('INSERT INTO "social_notifications"'))).toBe(false);
    expect(query.mock.calls.some(([sql]) => sql.includes("SET \"status\"='PROCESSED'"))).toBe(true);
  });

  it('marks a failed event for retry and increments its attempt count', async () => {
    const handler = vi.fn<QueryHandler>((sql) => {
      if (sql.includes('SELECT "id","eventType"')) return { rows: [{ ...event, attempts: 2 }], rowCount: 1 };
      if (sql.includes('FROM "users"')) return { rows: [{ '?column?': 1 }], rowCount: 1 };
      if (sql.includes('FROM "user_notification_preferences"')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO "social_notifications"')) throw new Error('temporary database failure');
      return { rows: [], rowCount: 1 };
    });
    const { pool, query } = createPool(handler);

    await expect(processNotificationOutboxBatch(pool)).resolves.toBe(0);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('"attempts"=$3'),
      ['outbox-1', 'RETRY', 3, 120, 'Error: temporary database failure'],
    );
  });

  it('moves an event to DEAD after the twelfth failed attempt', async () => {
    const handler = (sql: string): QueryResult => {
      if (sql.includes('SELECT "id","eventType"')) return { rows: [{ ...event, attempts: 11 }], rowCount: 1 };
      if (sql.includes('FROM "users"')) return { rows: [{ '?column?': 1 }], rowCount: 1 };
      if (sql.includes('FROM "user_notification_preferences"')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO "social_notifications"')) throw new Error('permanent failure');
      return { rows: [], rowCount: 1 };
    };
    const { pool, query } = createPool(handler);

    await expect(processNotificationOutboxBatch(pool)).resolves.toBe(0);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('"attempts"=$3'),
      ['outbox-1', 'DEAD', 12, 3600, 'Error: permanent failure'],
    );
  });
});
