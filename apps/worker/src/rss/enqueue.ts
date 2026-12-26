import dotenv from 'dotenv';
import { resolve } from 'node:path';
dotenv.config({ path: resolve(process.cwd(), '../../.env') });
import { createHash } from 'node:crypto';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import feeds from '../data/rss-sources.json';

const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6390', { maxRetriesPerRequest: null });
const queue = new Queue('rss-import', { connection });
async function main() {
  let queued = 0;
  for (const feed of feeds as Array<{url:string;canonicalUrl:string;enabled:boolean}>) {
    if (!feed.enabled) continue;
    await queue.add('sync-feed', feed, { jobId: `rss-${createHash('sha256').update(feed.canonicalUrl).digest('hex').slice(0,32)}`, attempts: 5,
      backoff: { type:'exponential', delay: 30_000 }, removeOnComplete: true, removeOnFail: 1000 });
    queued++;
  }
  process.stdout.write(`Queued ${queued} unique RSS feeds.\n`);
  await queue.close(); await connection.quit();
}
void main().catch(async error => { process.stderr.write(`${error instanceof Error ? error.message : 'RSS enqueue failed'}\n`); await queue.close(); await connection.quit(); process.exitCode=1; });
