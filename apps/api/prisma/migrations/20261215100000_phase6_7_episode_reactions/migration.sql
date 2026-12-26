-- هر کاربر برای هر اپیزود حداکثر یک واکنش فعال دارد.
CREATE TABLE "episode_reactions" (
  "userId" TEXT NOT NULL,
  "episodeId" TEXT NOT NULL,
  "reaction" VARCHAR(16) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "episode_reactions_pkey" PRIMARY KEY ("userId", "episodeId"),
  CONSTRAINT "episode_reactions_reaction_check" CHECK ("reaction" IN ('LIKE', 'LOVE', 'INSIGHTFUL', 'LAUGH')),
  CONSTRAINT "episode_reactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "episode_reactions_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "episode_reactions_episodeId_reaction_createdAt_idx" ON "episode_reactions"("episodeId", "reaction", "createdAt");
