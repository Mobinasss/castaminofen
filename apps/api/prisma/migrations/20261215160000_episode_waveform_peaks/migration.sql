ALTER TABLE "episodes"
  ADD COLUMN "waveformPeaks" JSONB,
  ADD COLUMN "waveformAudioUrl" VARCHAR(2048),
  ADD COLUMN "waveformAttemptedAudioUrl" VARCHAR(2048),
  ADD COLUMN "waveformAttemptedAt" TIMESTAMPTZ(3),
  ADD COLUMN "waveformGeneratedAt" TIMESTAMPTZ(3);

CREATE INDEX "episodes_waveform_pending_idx"
  ON "episodes" ("createdAt")
  WHERE "audioUrl" IS NOT NULL
    AND ("waveformPeaks" IS NULL OR "waveformAudioUrl" IS DISTINCT FROM "audioUrl");
