import type { Pool } from 'pg';

export async function processScheduledEpisodes(pool: Pool): Promise<{published:number}> {
  const client = await pool.connect();
  let published = 0;
  try {
    await client.query('BEGIN');
    const due = await client.query<{id:string;podcastId:string}>(
      `SELECT e."id", e."podcastId"
       FROM "episodes" e
       JOIN "podcasts" p ON p."id" = e."podcastId"
       WHERE e."status" = 'SCHEDULED'
         AND e."scheduledAt" IS NOT NULL
         AND e."scheduledAt" <= now()
         AND e."audioUrl" IS NOT NULL
         AND p."status" = 'PUBLISHED'
         AND p."visibility" = 'PUBLIC'
         AND p."deletedAt" IS NULL
       ORDER BY e."scheduledAt" ASC
       LIMIT 250
       FOR UPDATE OF e SKIP LOCKED`
    );
    if (due.rows.length) {
      for (const episode of due.rows) {
        const changed = await client.query(
          `UPDATE "episodes"
           SET "status"='PUBLISHED',"publishedAt"="scheduledAt","scheduledAt"=NULL,"updatedAt"=now()
            WHERE "id"=$1
              AND "status"='SCHEDULED'
              AND "scheduledAt" <= now()
              AND "audioUrl" IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM "podcasts" p
                WHERE p."id"="episodes"."podcastId"
                  AND p."status"='PUBLISHED'
                  AND p."visibility"='PUBLIC'
                  AND p."deletedAt" IS NULL
              )
           RETURNING "id"`,
          [episode.id]
        );
        if (changed.rowCount === 1) published++;
      }
      const podcastIds = [...new Set(due.rows.map(row => row.podcastId))];
      await client.query(
        `UPDATE "podcasts" p
         SET "totalEpisodes"=(SELECT count(*)::int FROM "episodes" e WHERE e."podcastId"=p."id" AND e."status"='PUBLISHED'),
             "updatedAt"=now()
         WHERE p."id"=ANY($1::text[])`,
        [podcastIds]
      );
    }
    await client.query('COMMIT');
    return {published};
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
