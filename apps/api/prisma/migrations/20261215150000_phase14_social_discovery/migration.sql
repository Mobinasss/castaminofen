CREATE TYPE "DirectChatRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

CREATE TABLE "direct_chat_requests" (
  "id" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "recipientId" TEXT NOT NULL,
  "message" VARCHAR(500),
  "status" "DirectChatRequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMPTZ(3),
  CONSTRAINT "direct_chat_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "direct_chat_requests_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "direct_chat_requests_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "direct_chat_requests_senderId_recipientId_key" ON "direct_chat_requests"("senderId", "recipientId");
CREATE INDEX "direct_chat_requests_recipientId_status_createdAt_idx" ON "direct_chat_requests"("recipientId", "status", "createdAt");
CREATE INDEX "direct_chat_requests_senderId_status_createdAt_idx" ON "direct_chat_requests"("senderId", "status", "createdAt");

ALTER TABLE "community_groups" ADD COLUMN "categoryId" TEXT;
ALTER TABLE "community_groups" ADD CONSTRAINT "community_groups_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "community_groups_categoryId_visibility_createdAt_idx"
  ON "community_groups"("categoryId", "visibility", "createdAt");
