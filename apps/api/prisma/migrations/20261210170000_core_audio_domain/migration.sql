CREATE TYPE "PodcastStatus" AS ENUM ('DRAFT','PUBLISHED','ARCHIVED');
CREATE TYPE "EpisodeStatus" AS ENUM ('DRAFT','PUBLISHED','SCHEDULED','ARCHIVED');
CREATE TYPE "ContentVisibility" AS ENUM ('PUBLIC','UNLISTED','PRIVATE');
CREATE TYPE "FeedSyncStatus" AS ENUM ('QUEUED','RUNNING','SUCCEEDED','PARTIAL','FAILED');

CREATE TABLE "podcasts" (
  "id" TEXT NOT NULL, "organizationId" TEXT, "createdByUserId" TEXT,
  "title" VARCHAR(180) NOT NULL, "slug" VARCHAR(200) NOT NULL,
  "description" TEXT, "language" VARCHAR(12) NOT NULL DEFAULT 'fa',
  "author" VARCHAR(180), "websiteUrl" VARCHAR(2048), "coverImageUrl" VARCHAR(2048),
  "status" "PodcastStatus" NOT NULL DEFAULT 'DRAFT',
  "visibility" "ContentVisibility" NOT NULL DEFAULT 'PUBLIC',
  "isExplicit" BOOLEAN NOT NULL DEFAULT false, "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  "totalEpisodes" INTEGER NOT NULL DEFAULT 0, "publishedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "podcasts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "podcasts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "creator_organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "podcasts_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "podcasts_slug_key" ON "podcasts"("slug");
CREATE INDEX "podcasts_status_visibility_publishedAt_idx" ON "podcasts"("status","visibility","publishedAt");
CREATE INDEX "podcasts_organizationId_status_idx" ON "podcasts"("organizationId","status");
CREATE INDEX "podcasts_createdByUserId_createdAt_idx" ON "podcasts"("createdByUserId","createdAt");
CREATE INDEX "podcasts_language_status_idx" ON "podcasts"("language","status");

CREATE TABLE "episodes" (
  "id" TEXT NOT NULL, "podcastId" TEXT NOT NULL, "guid" VARCHAR(2048) NOT NULL,
  "title" VARCHAR(300) NOT NULL, "slug" VARCHAR(320) NOT NULL, "description" TEXT,
  "audioUrl" VARCHAR(2048), "audioMimeType" VARCHAR(160), "audioFileSize" BIGINT,
  "durationSeconds" INTEGER, "imageUrl" VARCHAR(2048), "episodeNumber" INTEGER,
  "seasonNumber" INTEGER, "isExplicit" BOOLEAN NOT NULL DEFAULT false,
  "status" "EpisodeStatus" NOT NULL DEFAULT 'PUBLISHED',
  "publishedAt" TIMESTAMPTZ(3), "sourceUpdatedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "episodes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "episodes_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "episodes_podcastId_guid_key" ON "episodes"("podcastId","guid");
CREATE UNIQUE INDEX "episodes_podcastId_slug_key" ON "episodes"("podcastId","slug");
CREATE INDEX "episodes_podcastId_status_publishedAt_idx" ON "episodes"("podcastId","status","publishedAt");
CREATE INDEX "episodes_publishedAt_idx" ON "episodes"("publishedAt");

CREATE TABLE "podcast_feeds" (
  "id" TEXT NOT NULL, "podcastId" TEXT NOT NULL, "url" VARCHAR(2048) NOT NULL,
  "canonicalUrl" VARCHAR(2048) NOT NULL, "etag" VARCHAR(512), "lastModified" VARCHAR(512),
  "lastFetchedAt" TIMESTAMPTZ(3), "lastSuccessAt" TIMESTAMPTZ(3), "nextFetchAt" TIMESTAMPTZ(3),
  "lastHttpStatus" INTEGER, "lastError" VARCHAR(1000), "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "podcast_feeds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "podcast_feeds_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "podcast_feeds_url_key" ON "podcast_feeds"("url");
CREATE UNIQUE INDEX "podcast_feeds_canonicalUrl_key" ON "podcast_feeds"("canonicalUrl");
CREATE INDEX "podcast_feeds_enabled_nextFetchAt_idx" ON "podcast_feeds"("enabled","nextFetchAt");

CREATE TABLE "categories" (
  "id" TEXT NOT NULL, "name" VARCHAR(100) NOT NULL, "slug" VARCHAR(120) NOT NULL,
  "description" VARCHAR(500), "parentId" TEXT, "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "categories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "categories_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");
CREATE INDEX "categories_parentId_sortOrder_idx" ON "categories"("parentId","sortOrder");

CREATE TABLE "tags" (
  "id" TEXT NOT NULL, "name" VARCHAR(80) NOT NULL, "slug" VARCHAR(100) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");
CREATE UNIQUE INDEX "tags_slug_key" ON "tags"("slug");

CREATE TABLE "podcast_categories" (
  "podcastId" TEXT NOT NULL, "categoryId" TEXT NOT NULL,
  CONSTRAINT "podcast_categories_pkey" PRIMARY KEY ("podcastId","categoryId"),
  CONSTRAINT "podcast_categories_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "podcast_categories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "podcast_tags" (
  "podcastId" TEXT NOT NULL, "tagId" TEXT NOT NULL,
  CONSTRAINT "podcast_tags_pkey" PRIMARY KEY ("podcastId","tagId"),
  CONSTRAINT "podcast_tags_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "podcast_tags_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "feed_sync_runs" (
  "id" TEXT NOT NULL, "feedId" TEXT NOT NULL, "status" "FeedSyncStatus" NOT NULL DEFAULT 'QUEUED',
  "startedAt" TIMESTAMPTZ(3), "finishedAt" TIMESTAMPTZ(3), "httpStatus" INTEGER,
  "episodesSeen" INTEGER NOT NULL DEFAULT 0, "episodesAdded" INTEGER NOT NULL DEFAULT 0,
  "episodesUpdated" INTEGER NOT NULL DEFAULT 0, "errorMessage" VARCHAR(2000),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feed_sync_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "feed_sync_runs_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "podcast_feeds"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "feed_sync_runs_feedId_createdAt_idx" ON "feed_sync_runs"("feedId","createdAt");
CREATE INDEX "feed_sync_runs_status_createdAt_idx" ON "feed_sync_runs"("status","createdAt");

INSERT INTO "categories" ("id","name","slug","sortOrder","updatedAt") VALUES
('cat_persian','فارسی','persian',1,CURRENT_TIMESTAMP),
('cat_technology','فناوری','technology',2,CURRENT_TIMESTAMP),
('cat_culture','فرهنگ و هنر','culture-art',3,CURRENT_TIMESTAMP),
('cat_history','تاریخ','history',4,CURRENT_TIMESTAMP),
('cat_science','علم و دانش','science',5,CURRENT_TIMESTAMP),
('cat_business','کسب‌وکار','business',6,CURRENT_TIMESTAMP),
('cat_lifestyle','سبک زندگی','lifestyle',7,CURRENT_TIMESTAMP),
('cat_news','اخبار و تحلیل','news-analysis',8,CURRENT_TIMESTAMP),
('cat_storytelling','روایت و داستان','storytelling',9,CURRENT_TIMESTAMP);
