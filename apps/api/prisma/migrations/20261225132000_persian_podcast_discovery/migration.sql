CREATE TYPE "DiscoverySourceType" AS ENUM ('APPLE_PODCASTS', 'PODCAST_INDEX', 'SEED_RSS', 'MANUAL');
CREATE TYPE "DiscoveryRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');
CREATE TYPE "DiscoverySourceRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED');
CREATE TYPE "DiscoveredPodcastStatus" AS ENUM ('DISCOVERED', 'VALIDATING', 'CLASSIFYING', 'REVIEW', 'APPROVED', 'IMPORTED', 'REJECTED', 'DUPLICATE', 'FAILED');
CREATE TYPE "PersianLanguageClassification" AS ENUM ('DEFINITE_PERSIAN', 'LIKELY_PERSIAN', 'UNCERTAIN', 'LIKELY_NON_PERSIAN', 'NON_PERSIAN');
CREATE TYPE "DiscoveryDecisionType" AS ENUM ('APPROVED', 'REJECTED', 'RECLASSIFIED', 'DUPLICATE_RESOLVED', 'MERGED', 'MARKED_SEPARATE');

CREATE TABLE "discovery_sources" (
  "id" TEXT NOT NULL,
  "key" VARCHAR(80) NOT NULL,
  "name" VARCHAR(180) NOT NULL,
  "providerType" "DiscoverySourceType" NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "configuration" JSONB NOT NULL DEFAULT '{}',
  "lastRunAt" TIMESTAMPTZ(3),
  "lastSuccessAt" TIMESTAMPTZ(3),
  "lastError" VARCHAR(2000),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "discovery_sources_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "discovery_sources_key_key" ON "discovery_sources"("key");
CREATE INDEX "discovery_sources_enabled_providerType_idx" ON "discovery_sources"("enabled","providerType");

CREATE TABLE "discovery_runs" (
  "id" TEXT NOT NULL,
  "status" "DiscoveryRunStatus" NOT NULL DEFAULT 'QUEUED',
  "startedAt" TIMESTAMPTZ(3),
  "finishedAt" TIMESTAMPTZ(3),
  "sourcesAttempted" INTEGER NOT NULL DEFAULT 0,
  "candidatesFound" INTEGER NOT NULL DEFAULT 0,
  "candidatesApproved" INTEGER NOT NULL DEFAULT 0,
  "candidatesRejected" INTEGER NOT NULL DEFAULT 0,
  "candidatesReviewed" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" VARCHAR(2000),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discovery_runs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "discovery_runs_status_createdAt_idx" ON "discovery_runs"("status","createdAt");

CREATE TABLE "discovery_source_runs" (
  "id" TEXT NOT NULL,
  "discoveryRunId" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "status" "DiscoverySourceRunStatus" NOT NULL DEFAULT 'QUEUED',
  "startedAt" TIMESTAMPTZ(3),
  "finishedAt" TIMESTAMPTZ(3),
  "candidatesFound" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" VARCHAR(2000),
  CONSTRAINT "discovery_source_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "discovery_source_runs_discoveryRunId_fkey"
    FOREIGN KEY ("discoveryRunId") REFERENCES "discovery_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discovery_source_runs_sourceId_fkey"
    FOREIGN KEY ("sourceId") REFERENCES "discovery_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "discovery_source_runs_discoveryRunId_sourceId_key" ON "discovery_source_runs"("discoveryRunId","sourceId");
CREATE INDEX "discovery_source_runs_sourceId_startedAt_idx" ON "discovery_source_runs"("sourceId","startedAt");
CREATE INDEX "discovery_source_runs_status_startedAt_idx" ON "discovery_source_runs"("status","startedAt");

CREATE TABLE "discovered_podcasts" (
  "id" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "discoveryRunId" TEXT NOT NULL,
  "podcastId" TEXT,
  "duplicateOfId" TEXT,
  "title" VARCHAR(180) NOT NULL,
  "author" VARCHAR(180),
  "description" TEXT,
  "websiteUrl" VARCHAR(2048),
  "feedUrl" VARCHAR(2048),
  "canonicalFeedUrl" VARCHAR(2048),
  "imageUrl" VARCHAR(2048),
  "externalId" VARCHAR(512),
  "externalUrl" VARCHAR(2048),
  "language" VARCHAR(12),
  "languageScore" INTEGER,
  "languageClassification" "PersianLanguageClassification",
  "languageEvidence" JSONB,
  "status" "DiscoveredPodcastStatus" NOT NULL DEFAULT 'DISCOVERED',
  "firstDiscoveredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastDiscoveredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "importedAt" TIMESTAMPTZ(3),
  "lastError" VARCHAR(2000),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "discovered_podcasts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "discovered_podcasts_sourceId_fkey"
    FOREIGN KEY ("sourceId") REFERENCES "discovery_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discovered_podcasts_discoveryRunId_fkey"
    FOREIGN KEY ("discoveryRunId") REFERENCES "discovery_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discovered_podcasts_podcastId_fkey"
    FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "discovered_podcasts_duplicateOfId_fkey"
    FOREIGN KEY ("duplicateOfId") REFERENCES "discovered_podcasts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "discovered_podcasts_sourceId_externalId_key" ON "discovered_podcasts"("sourceId","externalId");
CREATE INDEX "discovered_podcasts_status_languageClassification_lastDiscoveredAt_idx"
  ON "discovered_podcasts"("status","languageClassification","lastDiscoveredAt");
CREATE INDEX "discovered_podcasts_canonicalFeedUrl_idx" ON "discovered_podcasts"("canonicalFeedUrl");
CREATE INDEX "discovered_podcasts_podcastId_status_idx" ON "discovered_podcasts"("podcastId","status");
CREATE INDEX "discovered_podcasts_duplicateOfId_idx" ON "discovered_podcasts"("duplicateOfId");

CREATE TABLE "podcast_source_identities" (
  "id" TEXT NOT NULL,
  "podcastId" TEXT NOT NULL,
  "provider" VARCHAR(80) NOT NULL,
  "externalId" VARCHAR(512) NOT NULL,
  "externalUrl" VARCHAR(2048),
  "feedUrl" VARCHAR(2048),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "podcast_source_identities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "podcast_source_identities_podcastId_fkey"
    FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "podcast_source_identities_provider_externalId_key" ON "podcast_source_identities"("provider","externalId");
CREATE INDEX "podcast_source_identities_podcastId_provider_idx" ON "podcast_source_identities"("podcastId","provider");

CREATE TABLE "podcast_language_assessments" (
  "id" TEXT NOT NULL,
  "podcastId" TEXT,
  "candidateId" TEXT,
  "language" VARCHAR(12) NOT NULL,
  "score" INTEGER NOT NULL,
  "classification" "PersianLanguageClassification" NOT NULL,
  "evidence" JSONB NOT NULL,
  "assessedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "podcast_language_assessments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "podcast_language_assessments_podcastId_fkey"
    FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "podcast_language_assessments_candidateId_fkey"
    FOREIGN KEY ("candidateId") REFERENCES "discovered_podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "podcast_language_assessments_podcastId_assessedAt_idx" ON "podcast_language_assessments"("podcastId","assessedAt");
CREATE INDEX "podcast_language_assessments_candidateId_assessedAt_idx" ON "podcast_language_assessments"("candidateId","assessedAt");

CREATE TABLE "discovery_decisions" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "type" "DiscoveryDecisionType" NOT NULL,
  "reason" VARCHAR(2000),
  "metadata" JSONB,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discovery_decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "discovery_decisions_candidateId_fkey"
    FOREIGN KEY ("candidateId") REFERENCES "discovered_podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discovery_decisions_actorUserId_fkey"
    FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "discovery_decisions_candidateId_createdAt_idx" ON "discovery_decisions"("candidateId","createdAt");
CREATE INDEX "discovery_decisions_actorUserId_createdAt_idx" ON "discovery_decisions"("actorUserId","createdAt");
