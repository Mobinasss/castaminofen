
-- Reconcile legacy Phase 3 enum labels with the supplied schema.prisma.
-- Never silently remap existing content: stop if retired labels are in use.

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM "episodes"
    WHERE "status"::text IN ('SCHEDULED', 'ARCHIVED')
  ) THEN
    RAISE EXCEPTION
      'Phase 4 migration blocked: episodes use SCHEDULED/ARCHIVED. Migrate those rows explicitly before retrying.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM "feed_sync_runs"
    WHERE "status"::text = 'PARTIAL'
  ) THEN
    RAISE EXCEPTION
      'Phase 4 migration blocked: feed_sync_runs contains PARTIAL. Resolve those records explicitly before retrying.';
  END IF;
END $$;

-- EpisodeStatus migration
ALTER TABLE "episodes"
  ALTER COLUMN "status" DROP DEFAULT;

ALTER TYPE "EpisodeStatus" RENAME TO "EpisodeStatus_legacy";

CREATE TYPE "EpisodeStatus" AS ENUM (
  'DRAFT',
  'PUBLISHED',
  'PROCESSING',
  'FAILED'
);

ALTER TABLE "episodes"
  ALTER COLUMN "status" TYPE "EpisodeStatus"
  USING ("status"::text::"EpisodeStatus");

ALTER TABLE "episodes"
  ALTER COLUMN "status" SET DEFAULT 'PUBLISHED'::"EpisodeStatus";

DROP TYPE "EpisodeStatus_legacy";


-- FeedSyncStatus migration
ALTER TABLE "feed_sync_runs"
  ALTER COLUMN "status" DROP DEFAULT;

ALTER TYPE "FeedSyncStatus" RENAME TO "FeedSyncStatus_legacy";

CREATE TYPE "FeedSyncStatus" AS ENUM (
  'QUEUED',
  'RUNNING',
  'SUCCEEDED',
  'FAILED'
);

ALTER TABLE "feed_sync_runs"
  ALTER COLUMN "status" TYPE "FeedSyncStatus"
  USING ("status"::text::"FeedSyncStatus");

ALTER TABLE "feed_sync_runs"
  ALTER COLUMN "status" SET DEFAULT 'QUEUED'::"FeedSyncStatus";

DROP TYPE "FeedSyncStatus_legacy";


CREATE TYPE "PlaylistVisibility" AS ENUM ('PRIVATE','UNLISTED','PUBLIC');

CREATE TABLE "podcast_subscriptions" (
  "userId" TEXT NOT NULL, "podcastId" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "podcast_subscriptions_pkey" PRIMARY KEY ("userId","podcastId"),
  CONSTRAINT "podcast_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "podcast_subscriptions_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "podcast_subscriptions_userId_createdAt_idx" ON "podcast_subscriptions"("userId","createdAt");
CREATE INDEX "podcast_subscriptions_podcastId_createdAt_idx" ON "podcast_subscriptions"("podcastId","createdAt");

CREATE TABLE "episode_favorites" (
  "userId" TEXT NOT NULL, "episodeId" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "episode_favorites_pkey" PRIMARY KEY ("userId","episodeId"),
  CONSTRAINT "episode_favorites_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "episode_favorites_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "episode_favorites_userId_createdAt_idx" ON "episode_favorites"("userId","createdAt");

CREATE TABLE "listening_progress" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "episodeId" TEXT NOT NULL, "positionSeconds" INTEGER NOT NULL DEFAULT 0,
  "durationSeconds" INTEGER, "completedAt" TIMESTAMPTZ(3), "lastPlayedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "listening_progress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "listening_progress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "listening_progress_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "listening_progress_userId_episodeId_key" ON "listening_progress"("userId","episodeId");
CREATE INDEX "listening_progress_userId_lastPlayedAt_idx" ON "listening_progress"("userId","lastPlayedAt");
CREATE INDEX "listening_progress_userId_completedAt_idx" ON "listening_progress"("userId","completedAt");

CREATE TABLE "listening_history" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "episodeId" TEXT NOT NULL, "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMPTZ(3), "listenedSeconds" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "listening_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "listening_history_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "listening_history_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "listening_history_userId_startedAt_idx" ON "listening_history"("userId","startedAt");
CREATE INDEX "listening_history_episodeId_startedAt_idx" ON "listening_history"("episodeId","startedAt");

CREATE TABLE "playlists" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "title" VARCHAR(120) NOT NULL, "description" VARCHAR(500),
  "slug" VARCHAR(160) NOT NULL, "visibility" "PlaylistVisibility" NOT NULL DEFAULT 'PRIVATE',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "playlists_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "playlists_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "playlists_slug_key" ON "playlists"("slug");
CREATE INDEX "playlists_userId_updatedAt_idx" ON "playlists"("userId","updatedAt");
CREATE INDEX "playlists_visibility_updatedAt_idx" ON "playlists"("visibility","updatedAt");

CREATE TABLE "playlist_items" (
  "id" TEXT NOT NULL, "playlistId" TEXT NOT NULL, "episodeId" TEXT NOT NULL, "position" INTEGER NOT NULL,
  "addedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "playlist_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "playlist_items_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "playlists"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "playlist_items_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "playlist_items_playlistId_episodeId_key" ON "playlist_items"("playlistId","episodeId");
CREATE UNIQUE INDEX "playlist_items_playlistId_position_key" ON "playlist_items"("playlistId","position");
CREATE INDEX "playlist_items_playlistId_position_idx" ON "playlist_items"("playlistId","position");

CREATE TABLE "recently_viewed_podcasts" (
  "userId" TEXT NOT NULL, "podcastId" TEXT NOT NULL, "viewedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "recently_viewed_podcasts_pkey" PRIMARY KEY ("userId","podcastId"),
  CONSTRAINT "recently_viewed_podcasts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "recently_viewed_podcasts_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "recently_viewed_podcasts_userId_viewedAt_idx" ON "recently_viewed_podcasts"("userId","viewedAt");

CREATE TABLE "user_category_interests" (
  "userId" TEXT NOT NULL, "categoryId" TEXT NOT NULL, "weight" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "user_category_interests_pkey" PRIMARY KEY ("userId","categoryId"),
  CONSTRAINT "user_category_interests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_category_interests_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "user_category_interests_userId_weight_idx" ON "user_category_interests"("userId","weight");

ALTER TABLE "listening_progress" ADD CONSTRAINT "listening_progress_position_nonnegative_check" CHECK ("positionSeconds" >= 0);
ALTER TABLE "listening_progress" ADD CONSTRAINT "listening_progress_duration_positive_check" CHECK ("durationSeconds" IS NULL OR "durationSeconds" > 0);
ALTER TABLE "listening_history" ADD CONSTRAINT "listening_history_seconds_nonnegative_check" CHECK ("listenedSeconds" >= 0);
ALTER TABLE "user_category_interests" ADD CONSTRAINT "user_category_interests_weight_nonnegative_check" CHECK ("weight" >= 0);
