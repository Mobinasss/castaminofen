ALTER TYPE "EpisodeStatus" ADD VALUE IF NOT EXISTS 'SCHEDULED';
ALTER TYPE "EpisodeStatus" ADD VALUE IF NOT EXISTS 'ARCHIVED';

ALTER TABLE "podcasts"
  ADD COLUMN IF NOT EXISTS "subtitle" VARCHAR(300),
  ADD COLUMN IF NOT EXISTS "shortDescription" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "publisherName" VARCHAR(180),
  ADD COLUMN IF NOT EXISTS "contactEmail" VARCHAR(320),
  ADD COLUMN IF NOT EXISTS "copyrightNotice" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "guid" VARCHAR(2048);

CREATE UNIQUE INDEX IF NOT EXISTS "podcasts_guid_key" ON "podcasts"("guid");

ALTER TABLE "episodes"
  ADD COLUMN IF NOT EXISTS "subtitle" VARCHAR(300),
  ADD COLUMN IF NOT EXISTS "author" VARCHAR(180),
  ADD COLUMN IF NOT EXISTS "websiteUrl" VARCHAR(2048),
  ADD COLUMN IF NOT EXISTS "episodeType" VARCHAR(20) NOT NULL DEFAULT 'FULL',
  ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMPTZ(3);

CREATE TABLE IF NOT EXISTS "podcast_media_uploads" (
  "id" TEXT NOT NULL,
  "podcastId" TEXT NOT NULL,
  "episodeId" TEXT,
  "userId" TEXT NOT NULL,
  "kind" VARCHAR(20) NOT NULL,
  "objectKey" VARCHAR(512) NOT NULL,
  "contentType" VARCHAR(160) NOT NULL,
  "expectedSize" BIGINT NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "usedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "podcast_media_uploads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "podcast_media_uploads_podcastId_fkey"
    FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "podcast_media_uploads_objectKey_key"
  ON "podcast_media_uploads"("objectKey");
CREATE INDEX IF NOT EXISTS "podcast_media_uploads_userId_expiresAt_usedAt_idx"
  ON "podcast_media_uploads"("userId","expiresAt","usedAt");
CREATE INDEX IF NOT EXISTS "podcast_media_uploads_podcastId_kind_episodeId_idx"
  ON "podcast_media_uploads"("podcastId","kind","episodeId");
