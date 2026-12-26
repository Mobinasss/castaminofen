import type { Pool } from 'pg';
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
type OutboxRow = { id: string; event_type: string; payload: { recipientId: string; actorId?: string | null; type: string; entityType: string; entityId: string }; dedupe_key: string; attempts: number };
// پردازش Outbox با قفل ردیفی؛ در صورت توقف Worker، رویدادها پس از آزادشدن قفل دوباره قابل پردازش‌اند.
export async function processNotificationOutboxBatch(pool: Pool, batchSize = 50): Promise<number> {
  const client = await pool.connect(); let processed = 0;
  try {
    await client.query('BEGIN');
    const selected = await client.query<OutboxRow>(`SELECT "id","eventType" AS event_type,"payload","dedupeKey" AS dedupe_key,"attempts" FROM "notification_outbox" WHERE "status" IN ('PENDING','RETRY') AND "availableAt" <= NOW() ORDER BY "createdAt" ASC LIMIT $1 FOR UPDATE SKIP LOCKED`, [batchSize]);
    for (const row of selected.rows) {
      const p = row.payload;
      await client.query(`UPDATE "notification_outbox" SET "lockedAt"=NOW() WHERE "id"=$1`, [row.id]);
      await client.query('SAVEPOINT notification_event');
      try {
        const recipient = await client.query(`SELECT 1 FROM "users" WHERE "id"=$1 AND "status"='ACTIVE' AND "deletedAt" IS NULL`, [p.recipientId]);
        if (recipient.rowCount === 0) {
          await client.query(`UPDATE "notification_outbox" SET "status"='PROCESSED',"processedAt"=NOW(),"lockedAt"=NULL,"lastError"=NULL WHERE "id"=$1`, [row.id]);
          await client.query('RELEASE SAVEPOINT notification_event'); processed++; continue;
        }
        let actorId = p.actorId ?? null;
        if (actorId) { const actor = await client.query(`SELECT 1 FROM "users" WHERE "id"=$1 AND "status"='ACTIVE' AND "deletedAt" IS NULL`, [actorId]); if (actor.rowCount === 0) actorId = null; }
        const preference = await client.query<{ enabled: boolean }>(`SELECT CASE WHEN $2 IN ('NEW_FOLLOWER') THEN "follows" WHEN $2 IN ('POST_LIKE','POST_COMMENT','POST_REPOST','COMMENT_REPLY','COMMENT_LIKE','DISCUSSION_REPLY') THEN "socialInteractions" WHEN $2 IN ('POST_MENTION','COMMENT_MENTION') THEN "mentions" WHEN $2='DIRECT_MESSAGE' THEN "directMessages" WHEN $2='FOLLOWED_CREATOR_NEW_EPISODE' THEN "newEpisodes" WHEN $2 IN ('GROUP_POST','GROUP_ACTIVITY','GROUP_INVITE') THEN "groupActivity" ELSE true END AS enabled FROM "user_notification_preferences" WHERE "userId"=$1`, [p.recipientId,p.type]);
        const enabled = preference.rows[0]?.enabled ?? true;
        if (enabled) await client.query(`INSERT INTO "social_notifications" ("id","recipientId","actorId","type","entityType","entityId","dedupeKey","createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,NOW()) ON CONFLICT ("dedupeKey") DO NOTHING`, [`notif_${row.id}`,p.recipientId,actorId,p.type,p.entityType,p.entityId,row.dedupe_key]);
        await client.query(`UPDATE "notification_outbox" SET "status"='PROCESSED',"processedAt"=NOW(),"lockedAt"=NULL,"lastError"=NULL WHERE "id"=$1`, [row.id]);
        await client.query('RELEASE SAVEPOINT notification_event'); processed++;
      } catch (error) {
        await client.query('ROLLBACK TO SAVEPOINT notification_event');
        await client.query('RELEASE SAVEPOINT notification_event');
        const attempts = row.attempts + 1; const terminal = attempts >= 12;
        await client.query(`UPDATE "notification_outbox" SET "status"=$2,"attempts"=$3,"availableAt"=NOW()+($4::text || ' seconds')::interval,"lockedAt"=NULL,"lastError"=$5 WHERE "id"=$1`, [row.id,terminal?'DEAD':'RETRY',attempts,Math.min(3600,15 * 2 ** Math.min(attempts,8)),String(error).slice(0,1000)]);
      }
    }
    await client.query('COMMIT'); return processed;
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
export async function runNotificationOutbox(pool: Pool, signal: { stopping: boolean }) {
  while (!signal.stopping) { try { const count = await processNotificationOutboxBatch(pool); if (count === 0) await sleep(1000); } catch (error) { process.stderr.write(`${JSON.stringify({service:'notification-outbox',error:String(error)})}\n`); await sleep(3000); } }
}
