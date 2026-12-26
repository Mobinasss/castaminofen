CREATE TABLE "discovery_run_candidates" (
  "discoveryRunId" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "status" "DiscoveredPodcastStatus" NOT NULL,
  "observedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discovery_run_candidates_pkey"
    PRIMARY KEY ("discoveryRunId","candidateId"),
  CONSTRAINT "discovery_run_candidates_discoveryRunId_fkey"
    FOREIGN KEY ("discoveryRunId") REFERENCES "discovery_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discovery_run_candidates_candidateId_fkey"
    FOREIGN KEY ("candidateId") REFERENCES "discovered_podcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "discovery_run_candidates_discoveryRunId_status_idx"
  ON "discovery_run_candidates"("discoveryRunId","status");

INSERT INTO "discovery_run_candidates" ("discoveryRunId","candidateId","status","observedAt")
SELECT "discoveryRunId","id","status","createdAt"
FROM "discovered_podcasts"
ON CONFLICT ("discoveryRunId","candidateId") DO NOTHING;
