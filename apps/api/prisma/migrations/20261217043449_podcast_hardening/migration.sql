ALTER TABLE "podcast_media_uploads"
  ADD COLUMN IF NOT EXISTS "uploadId" VARCHAR(512),
  ADD COLUMN IF NOT EXISTS "uploadMode" VARCHAR(20) NOT NULL DEFAULT 'SINGLE',
  ADD COLUMN IF NOT EXISTS "partSize" INTEGER,
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "abortedAt" TIMESTAMPTZ(3);

CREATE INDEX IF NOT EXISTS "podcast_media_uploads_expired_multipart_idx"
  ON "podcast_media_uploads" ("expiresAt", "usedAt", "abortedAt")
  WHERE "uploadMode" = 'MULTIPART';
