CREATE TYPE "SocialPostVisibility" AS ENUM ('PUBLIC', 'FOLLOWERS');
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'POST_LIKE';
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'POST_COMMENT';
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'POST_REPOST';
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'POST';
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'POST_COMMENT';

CREATE TABLE "social_posts" (
  "id" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "body" VARCHAR(2000) NOT NULL,
  "episodeId" TEXT,
  "podcastId" TEXT,
  "timestampSeconds" INTEGER,
  "visibility" "SocialPostVisibility" NOT NULL DEFAULT 'PUBLIC',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "social_posts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_posts_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "social_posts_podcastId_fkey" FOREIGN KEY ("podcastId") REFERENCES "podcasts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "social_posts_timestamp_nonnegative" CHECK ("timestampSeconds" IS NULL OR "timestampSeconds" >= 0)
);
CREATE INDEX "social_posts_authorId_createdAt_id_idx" ON "social_posts"("authorId", "createdAt", "id");
CREATE INDEX "social_posts_visibility_createdAt_id_idx" ON "social_posts"("visibility", "createdAt", "id");
CREATE INDEX "social_posts_episodeId_idx" ON "social_posts"("episodeId");

CREATE TABLE "social_post_likes" (
  "postId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_post_likes_pkey" PRIMARY KEY ("postId", "userId"),
  CONSTRAINT "social_post_likes_postId_fkey" FOREIGN KEY ("postId") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "social_post_likes_userId_createdAt_idx" ON "social_post_likes"("userId", "createdAt");

CREATE TABLE "social_post_reposts" (
  "postId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_post_reposts_pkey" PRIMARY KEY ("postId", "userId"),
  CONSTRAINT "social_post_reposts_postId_fkey" FOREIGN KEY ("postId") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_reposts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "social_post_reposts_userId_createdAt_idx" ON "social_post_reposts"("userId", "createdAt");

CREATE TABLE "social_post_comments" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "parentId" TEXT,
  "body" VARCHAR(1200) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "social_post_comments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "social_post_comments_postId_fkey" FOREIGN KEY ("postId") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_comments_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "social_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "social_post_comments_postId_createdAt_idx" ON "social_post_comments"("postId", "createdAt");
CREATE INDEX "social_post_comments_parentId_createdAt_idx" ON "social_post_comments"("parentId", "createdAt");
CREATE INDEX "social_post_comments_authorId_createdAt_idx" ON "social_post_comments"("authorId", "createdAt");
