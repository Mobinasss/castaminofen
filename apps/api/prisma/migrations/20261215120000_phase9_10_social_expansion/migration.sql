-- Phase 9/10: social discovery, explicit listening consent and richer interactions.
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'POST_MENTION';
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'COMMENT_MENTION';

CREATE TYPE "SocialPostActivityType" AS ENUM ('POST', 'EPISODE_SHARE', 'PODCAST_SHARE', 'PLAYLIST_SHARE', 'LISTENING_ACTIVITY');

ALTER TABLE "user_profiles"
  ADD COLUMN "shareListeningActivity" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE "social_post_reposts" ADD COLUMN "comment" VARCHAR(500);
ALTER TABLE "social_posts" ADD COLUMN "moderationHiddenAt" TIMESTAMPTZ(3);
ALTER TABLE "social_post_comments" ADD COLUMN "moderationHiddenAt" TIMESTAMPTZ(3);
CREATE INDEX "social_posts_moderationHiddenAt_idx" ON "social_posts"("moderationHiddenAt");
CREATE INDEX "social_post_comments_moderationHiddenAt_idx" ON "social_post_comments"("moderationHiddenAt");

ALTER TABLE "social_posts"
  ADD COLUMN "playlistId" TEXT,
  ADD COLUMN "activityType" "SocialPostActivityType" NOT NULL DEFAULT 'POST';

ALTER TABLE "social_posts"
  ADD CONSTRAINT "social_posts_playlistId_fkey"
  FOREIGN KEY ("playlistId") REFERENCES "playlists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "social_posts_playlistId_idx" ON "social_posts"("playlistId");
CREATE INDEX "social_posts_activityType_createdAt_id_idx" ON "social_posts"("activityType", "createdAt", "id");

CREATE TABLE "social_post_saves" (
  "postId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_post_saves_pkey" PRIMARY KEY ("postId", "userId"),
  CONSTRAINT "social_post_saves_postId_fkey" FOREIGN KEY ("postId") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_saves_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "social_post_saves_userId_createdAt_idx" ON "social_post_saves"("userId", "createdAt");

CREATE TABLE "social_post_comment_reactions" (
  "commentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reaction" VARCHAR(20) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "social_post_comment_reactions_pkey" PRIMARY KEY ("commentId", "userId"),
  CONSTRAINT "social_post_comment_reactions_reaction_check" CHECK ("reaction" IN ('LIKE','LOVE','LAUGH','INSIGHTFUL')),
  CONSTRAINT "social_post_comment_reactions_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "social_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_comment_reactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "social_post_comment_reactions_commentId_reaction_idx" ON "social_post_comment_reactions"("commentId", "reaction");
CREATE INDEX "social_post_comment_reactions_userId_createdAt_idx" ON "social_post_comment_reactions"("userId", "createdAt");

CREATE TABLE "social_post_mentions" (
  "id" TEXT NOT NULL,
  "postId" TEXT,
  "commentId" TEXT,
  "actorId" TEXT NOT NULL,
  "mentionedUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_post_mentions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "social_post_mentions_exactly_one_target_check" CHECK (("postId" IS NOT NULL AND "commentId" IS NULL) OR ("postId" IS NULL AND "commentId" IS NOT NULL)),
  CONSTRAINT "social_post_mentions_postId_fkey" FOREIGN KEY ("postId") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_mentions_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "social_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_mentions_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_post_mentions_mentionedUserId_fkey" FOREIGN KEY ("mentionedUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "social_post_mentions_postId_mentionedUserId_key" ON "social_post_mentions"("postId", "mentionedUserId");
CREATE UNIQUE INDEX "social_post_mentions_commentId_mentionedUserId_key" ON "social_post_mentions"("commentId", "mentionedUserId");
CREATE INDEX "social_post_mentions_mentionedUserId_createdAt_idx" ON "social_post_mentions"("mentionedUserId", "createdAt");
