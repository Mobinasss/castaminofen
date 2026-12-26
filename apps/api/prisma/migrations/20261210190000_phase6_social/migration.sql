CREATE TYPE "ProfileVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
CREATE TYPE "SocialNotificationType" AS ENUM ('NEW_FOLLOWER', 'COMMENT_REPLY', 'COMMENT_LIKE', 'DISCUSSION_REPLY', 'FOLLOWED_CREATOR_NEW_EPISODE');
CREATE TYPE "ModerationStatus" AS ENUM ('PENDING', 'REVIEWING', 'RESOLVED', 'DISMISSED');
CREATE TYPE "ReportTargetType" AS ENUM ('USER', 'COMMENT', 'DISCUSSION', 'DISCUSSION_REPLY');

ALTER TABLE "user_profiles" ADD COLUMN "visibility" "ProfileVisibility" NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE "user_profiles" ADD COLUMN "showActivity" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "user_follows" (
  "followerId" TEXT NOT NULL, "followingId" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_follows_pkey" PRIMARY KEY ("followerId", "followingId"),
  CONSTRAINT "user_follows_no_self" CHECK ("followerId" <> "followingId"),
  CONSTRAINT "user_follows_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_follows_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "user_follows_followingId_createdAt_idx" ON "user_follows"("followingId", "createdAt");
CREATE INDEX "user_follows_followerId_createdAt_idx" ON "user_follows"("followerId", "createdAt");

CREATE TABLE "user_blocks" (
  "blockerId" TEXT NOT NULL, "blockedId" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("blockerId", "blockedId"),
  CONSTRAINT "user_blocks_no_self" CHECK ("blockerId" <> "blockedId"),
  CONSTRAINT "user_blocks_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_blocks_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "user_blocks_blockedId_createdAt_idx" ON "user_blocks"("blockedId", "createdAt");

CREATE TABLE "episode_comments" (
  "id" TEXT NOT NULL, "episodeId" TEXT NOT NULL, "authorId" TEXT NOT NULL, "parentId" TEXT,
  "timestampSeconds" INTEGER NOT NULL, "audioUrlSnapshot" VARCHAR(2048), "audioSourceUpdatedAt" TIMESTAMPTZ(3), "body" VARCHAR(2000) NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "episode_comments_pkey" PRIMARY KEY ("id"), CONSTRAINT "episode_comments_timestamp_nonnegative" CHECK ("timestampSeconds" >= 0),
  CONSTRAINT "episode_comments_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "episode_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "episode_comments_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "episode_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "episode_comments_episodeId_timestampSeconds_createdAt_idx" ON "episode_comments"("episodeId", "timestampSeconds", "createdAt");
CREATE INDEX "episode_comments_parentId_createdAt_idx" ON "episode_comments"("parentId", "createdAt");
CREATE INDEX "episode_comments_authorId_createdAt_idx" ON "episode_comments"("authorId", "createdAt");

CREATE TABLE "episode_comment_likes" (
  "commentId" TEXT NOT NULL, "userId" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "episode_comment_likes_pkey" PRIMARY KEY ("commentId", "userId"),
  CONSTRAINT "episode_comment_likes_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "episode_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "episode_comment_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "episode_comment_likes_userId_createdAt_idx" ON "episode_comment_likes"("userId", "createdAt");

CREATE TABLE "episode_discussions" (
  "id" TEXT NOT NULL, "episodeId" TEXT NOT NULL, "authorId" TEXT NOT NULL, "title" VARCHAR(160) NOT NULL,
  "body" VARCHAR(3000) NOT NULL, "startSeconds" INTEGER NOT NULL, "endSeconds" INTEGER, "audioUrlSnapshot" VARCHAR(2048), "audioSourceUpdatedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(3) NOT NULL, "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "episode_discussions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "episode_discussions_valid_range" CHECK ("startSeconds" >= 0 AND ("endSeconds" IS NULL OR "endSeconds" >= "startSeconds")),
  CONSTRAINT "episode_discussions_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "episode_discussions_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "episode_discussions_episodeId_startSeconds_createdAt_idx" ON "episode_discussions"("episodeId", "startSeconds", "createdAt");
CREATE INDEX "episode_discussions_authorId_createdAt_idx" ON "episode_discussions"("authorId", "createdAt");

CREATE TABLE "discussion_replies" (
  "id" TEXT NOT NULL, "discussionId" TEXT NOT NULL, "authorId" TEXT NOT NULL, "parentId" TEXT,
  "body" VARCHAR(2000) NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "discussion_replies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "discussion_replies_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "episode_discussions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discussion_replies_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discussion_replies_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "discussion_replies"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "discussion_replies_discussionId_createdAt_idx" ON "discussion_replies"("discussionId", "createdAt");
CREATE INDEX "discussion_replies_parentId_createdAt_idx" ON "discussion_replies"("parentId", "createdAt");

CREATE TABLE "social_notifications" (
  "id" TEXT NOT NULL, "recipientId" TEXT NOT NULL, "actorId" TEXT, "type" "SocialNotificationType" NOT NULL,
  "entityType" VARCHAR(40) NOT NULL, "entityId" VARCHAR(128) NOT NULL, "dedupeKey" VARCHAR(220) NOT NULL,
  "readAt" TIMESTAMPTZ(3), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_notifications_pkey" PRIMARY KEY ("id"), CONSTRAINT "social_notifications_dedupeKey_key" UNIQUE ("dedupeKey"),
  CONSTRAINT "social_notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_notifications_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "social_notifications_recipientId_readAt_createdAt_idx" ON "social_notifications"("recipientId", "readAt", "createdAt");

CREATE TABLE "moderation_reports" (
  "id" TEXT NOT NULL, "reporterId" TEXT NOT NULL, "targetType" "ReportTargetType" NOT NULL, "targetId" VARCHAR(128) NOT NULL,
  "reason" VARCHAR(80) NOT NULL, "details" VARCHAR(1000), "status" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
  "moderatorId" TEXT, "resolutionNote" VARCHAR(1000), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "reviewedAt" TIMESTAMPTZ(3),
  CONSTRAINT "moderation_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "moderation_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "moderation_reports_moderatorId_fkey" FOREIGN KEY ("moderatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "moderation_reports_status_createdAt_idx" ON "moderation_reports"("status", "createdAt");
CREATE INDEX "moderation_reports_targetType_targetId_createdAt_idx" ON "moderation_reports"("targetType", "targetId", "createdAt");
CREATE INDEX "moderation_reports_reporterId_createdAt_idx" ON "moderation_reports"("reporterId", "createdAt");

CREATE TABLE "avatar_uploads" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "objectKey" VARCHAR(512) NOT NULL, "contentType" VARCHAR(80) NOT NULL,
  "expectedSize" INTEGER NOT NULL, "expiresAt" TIMESTAMPTZ(3) NOT NULL, "usedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "avatar_uploads_pkey" PRIMARY KEY ("id"), CONSTRAINT "avatar_uploads_objectKey_key" UNIQUE ("objectKey"),
  CONSTRAINT "avatar_uploads_size_check" CHECK ("expectedSize" > 0 AND "expectedSize" <= 5242880),
  CONSTRAINT "avatar_uploads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "avatar_uploads_userId_expiresAt_usedAt_idx" ON "avatar_uploads"("userId", "expiresAt", "usedAt");
