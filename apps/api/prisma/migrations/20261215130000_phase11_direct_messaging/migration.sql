-- Phase 11: private text-only one-to-one messaging.
CREATE TYPE "DirectMessagePrivacy" AS ENUM ('EVERYONE', 'FOLLOWING', 'NOBODY');
ALTER TYPE "SocialNotificationType" ADD VALUE IF NOT EXISTS 'DIRECT_MESSAGE';
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'CONVERSATION';
ALTER TABLE "user_profiles" ADD COLUMN "messagePrivacy" "DirectMessagePrivacy" NOT NULL DEFAULT 'FOLLOWING';

CREATE TABLE "direct_conversations" (
  "id" TEXT NOT NULL,
  "userLowId" TEXT NOT NULL,
  "userHighId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "lastMessageAt" TIMESTAMPTZ(3),
  CONSTRAINT "direct_conversations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "direct_conversations_userLowId_fkey" FOREIGN KEY ("userLowId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "direct_conversations_userHighId_fkey" FOREIGN KEY ("userHighId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "direct_conversations_distinct_users_check" CHECK ("userLowId" COLLATE "C" < "userHighId" COLLATE "C")
);
CREATE UNIQUE INDEX "direct_conversations_userLowId_userHighId_key" ON "direct_conversations"("userLowId", "userHighId");
CREATE INDEX "direct_conversations_userLowId_lastMessageAt_idx" ON "direct_conversations"("userLowId", "lastMessageAt");
CREATE INDEX "direct_conversations_userHighId_lastMessageAt_idx" ON "direct_conversations"("userHighId", "lastMessageAt");

CREATE TABLE "direct_conversation_members" (
  "conversationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastReadAt" TIMESTAMPTZ(3),
  CONSTRAINT "direct_conversation_members_pkey" PRIMARY KEY ("conversationId", "userId"),
  CONSTRAINT "direct_conversation_members_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "direct_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "direct_conversation_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "direct_conversation_members_userId_lastReadAt_idx" ON "direct_conversation_members"("userId", "lastReadAt");

CREATE TABLE "direct_messages" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "body" VARCHAR(4000) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "editedAt" TIMESTAMPTZ(3),
  "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "direct_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "direct_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "direct_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "direct_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "direct_messages_body_not_empty_check" CHECK (length(btrim("body")) BETWEEN 1 AND 4000)
);
CREATE INDEX "direct_messages_conversationId_createdAt_id_idx" ON "direct_messages"("conversationId", "createdAt", "id");
CREATE INDEX "direct_messages_senderId_createdAt_idx" ON "direct_messages"("senderId", "createdAt");
