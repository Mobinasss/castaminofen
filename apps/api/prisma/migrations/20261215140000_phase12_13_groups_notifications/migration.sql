-- Phase 12-13: listener groups, notification preferences and durable notification outbox.
CREATE TYPE "CommunityGroupVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
CREATE TYPE "CommunityGroupRole" AS ENUM ('OWNER', 'ADMIN', 'MODERATOR', 'MEMBER');
CREATE TYPE "CommunityGroupMemberStatus" AS ENUM ('ACTIVE', 'BANNED');
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'GROUP_POST';
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'GROUP_INVITE';
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'GROUP_ACTIVITY';
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'GROUP';
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'GROUP_POST';
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'GROUP_COMMENT';

CREATE TABLE "community_groups" (
  "id" TEXT NOT NULL, "slug" VARCHAR(100) NOT NULL, "name" VARCHAR(100) NOT NULL,
  "description" VARCHAR(1000), "rules" VARCHAR(5000), "visibility" "CommunityGroupVisibility" NOT NULL DEFAULT 'PUBLIC',
  "ownerId" TEXT NOT NULL, "podcastId" TEXT, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, "archivedAt" TIMESTAMPTZ(3),
  CONSTRAINT "community_groups_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "community_groups_slug_key" ON "community_groups"("slug");
CREATE INDEX "community_groups_visibility_createdAt_idx" ON "community_groups"("visibility","createdAt");
CREATE UNIQUE INDEX "community_groups_podcastId_key" ON "community_groups"("podcastId");
CREATE INDEX "community_groups_podcastId_createdAt_idx" ON "community_groups"("podcastId","createdAt");
ALTER TABLE "community_groups" ADD CONSTRAINT "community_groups_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_groups" ADD CONSTRAINT "community_groups_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "community_group_members" (
  "groupId" TEXT NOT NULL, "userId" TEXT NOT NULL, "role" "CommunityGroupRole" NOT NULL DEFAULT 'MEMBER',
  "status" "CommunityGroupMemberStatus" NOT NULL DEFAULT 'ACTIVE', "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_group_members_pkey" PRIMARY KEY ("groupId","userId")
);
CREATE INDEX "community_group_members_userId_joinedAt_idx" ON "community_group_members"("userId","joinedAt");
CREATE INDEX "community_group_members_groupId_role_status_idx" ON "community_group_members"("groupId","role","status");
ALTER TABLE "community_group_members" ADD CONSTRAINT "community_group_members_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "community_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_group_members" ADD CONSTRAINT "community_group_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "community_group_posts" (
  "id" TEXT NOT NULL, "groupId" TEXT NOT NULL, "authorId" TEXT NOT NULL, "body" VARCHAR(4000) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "deletedAt" TIMESTAMPTZ(3), "hiddenAt" TIMESTAMPTZ(3), CONSTRAINT "community_group_posts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "community_group_posts_groupId_createdAt_id_idx" ON "community_group_posts"("groupId","createdAt","id");
CREATE INDEX "community_group_posts_authorId_createdAt_idx" ON "community_group_posts"("authorId","createdAt");
ALTER TABLE "community_group_posts" ADD CONSTRAINT "community_group_posts_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "community_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_group_posts" ADD CONSTRAINT "community_group_posts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "community_group_comments" (
  "id" TEXT NOT NULL, "postId" TEXT NOT NULL, "authorId" TEXT NOT NULL, "parentId" TEXT,
  "body" VARCHAR(2000) NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, "deletedAt" TIMESTAMPTZ(3), "hiddenAt" TIMESTAMPTZ(3),
  CONSTRAINT "community_group_comments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "community_group_comments_postId_createdAt_idx" ON "community_group_comments"("postId","createdAt");
CREATE INDEX "community_group_comments_parentId_createdAt_idx" ON "community_group_comments"("parentId","createdAt");
ALTER TABLE "community_group_comments" ADD CONSTRAINT "community_group_comments_postId_fkey" FOREIGN KEY ("postId") REFERENCES "community_group_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_group_comments" ADD CONSTRAINT "community_group_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_group_comments" ADD CONSTRAINT "community_group_comments_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "community_group_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "community_group_invites" (
  "id" TEXT NOT NULL, "groupId" TEXT NOT NULL, "createdById" TEXT NOT NULL, "tokenHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3), "maxUses" INTEGER, "useCount" INTEGER NOT NULL DEFAULT 0,
  "revokedAt" TIMESTAMPTZ(3), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_group_invites_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "community_group_invites_tokenHash_key" ON "community_group_invites"("tokenHash");
CREATE INDEX "community_group_invites_groupId_createdAt_idx" ON "community_group_invites"("groupId","createdAt");
ALTER TABLE "community_group_invites" ADD CONSTRAINT "community_group_invites_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "community_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_group_invites" ADD CONSTRAINT "community_group_invites_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "user_notification_preferences" (
  "userId" TEXT NOT NULL, "follows" BOOLEAN NOT NULL DEFAULT TRUE, "socialInteractions" BOOLEAN NOT NULL DEFAULT TRUE,
  "mentions" BOOLEAN NOT NULL DEFAULT TRUE, "directMessages" BOOLEAN NOT NULL DEFAULT TRUE, "newEpisodes" BOOLEAN NOT NULL DEFAULT TRUE,
  "groupActivity" BOOLEAN NOT NULL DEFAULT TRUE, "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "user_notification_preferences_pkey" PRIMARY KEY ("userId")
);
ALTER TABLE "user_notification_preferences" ADD CONSTRAINT "user_notification_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "notification_outbox" (
  "id" TEXT NOT NULL, "eventType" VARCHAR(50) NOT NULL, "payload" JSONB NOT NULL, "dedupeKey" VARCHAR(220) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING', "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "lockedAt" TIMESTAMPTZ(3),
  "processedAt" TIMESTAMPTZ(3), "lastError" VARCHAR(1000), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "notification_outbox_dedupeKey_key" ON "notification_outbox"("dedupeKey");
CREATE INDEX "notification_outbox_status_availableAt_createdAt_idx" ON "notification_outbox"("status","availableAt","createdAt");

-- دفاع لایه دیتابیس در برابر شمارنده دعوت نامعتبر و وضعیت صف ناشناخته.
ALTER TABLE "community_group_invites" ADD CONSTRAINT "community_group_invites_maxUses_positive_check" CHECK ("maxUses" IS NULL OR "maxUses" > 0);
ALTER TABLE "community_group_invites" ADD CONSTRAINT "community_group_invites_useCount_nonnegative_check" CHECK ("useCount" >= 0);
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_attempts_nonnegative_check" CHECK ("attempts" >= 0);
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_status_check" CHECK ("status" IN ('PENDING','RETRY','PROCESSED','DEAD'));
