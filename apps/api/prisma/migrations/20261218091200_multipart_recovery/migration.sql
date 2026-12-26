ALTER TABLE "podcast_media_uploads"
  ADD COLUMN IF NOT EXISTS "completionStartedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "storageCompletedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "abortRequestedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "lastError" VARCHAR(1000);

CREATE INDEX IF NOT EXISTS "podcast_media_uploads_recovery_idx"
  ON "podcast_media_uploads" ("usedAt", "abortedAt", "completionStartedAt", "expiresAt");
