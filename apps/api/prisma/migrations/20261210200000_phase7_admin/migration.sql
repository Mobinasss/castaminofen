-- Phase 7: platform administration. Existing SUPER_ADMIN seed remains unchanged.
INSERT INTO "roles" ("id", "key", "name", "scope", "isSystem") VALUES
  ('role_platform_admin', 'PLATFORM_ADMIN', 'Platform administrator', 'GLOBAL', true),
  ('role_moderator', 'MODERATOR', 'Content and community moderator', 'GLOBAL', true)
ON CONFLICT ("key", "scope") DO NOTHING;

CREATE TABLE "platform_settings" (
  "key" VARCHAR(120) NOT NULL,
  "value" JSONB NOT NULL,
  "updatedBy" VARCHAR(128),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "platform_settings_updatedAt_idx" ON "platform_settings"("updatedAt");
