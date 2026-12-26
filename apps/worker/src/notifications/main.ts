import dotenv from 'dotenv';
import { resolve } from 'node:path';
dotenv.config({ path: resolve(process.cwd(), '../../.env') });
import { Pool } from 'pg';
import { runNotificationOutbox } from './outbox-processor';
async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required by the notification worker');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 });
  await pool.query('SELECT 1');
  const signal = { stopping: false };
  const runner = runNotificationOutbox(pool, signal);
  process.stdout.write(`${JSON.stringify({ service: 'notification-outbox-worker', status: 'ready', batchSize: 50, pollIntervalMs: 1000 })}\n`);
  const shutdown = async () => { signal.stopping = true; await runner; await pool.end(); };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}
void main().catch(error => { process.stderr.write(`${JSON.stringify({ service: 'notification-outbox-worker', error: String(error) })}\n`); process.exitCode = 1; });
