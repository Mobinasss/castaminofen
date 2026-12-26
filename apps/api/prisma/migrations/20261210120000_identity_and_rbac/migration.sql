CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'ARCHIVED');
CREATE TYPE "RoleScope" AS ENUM ('GLOBAL', 'ORGANIZATION');
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');

CREATE TABLE "users" (
  "id" TEXT NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "emailNormalized" VARCHAR(320) NOT NULL,
  "passwordHash" VARCHAR(255) NOT NULL,
  "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
  "emailVerifiedAt" TIMESTAMPTZ(3),
  "lastLoginAt" TIMESTAMPTZ(3),
  "passwordChangedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_emailNormalized_key" ON "users"("emailNormalized");
CREATE INDEX "users_status_createdAt_idx" ON "users"("status", "createdAt");
CREATE INDEX "users_deletedAt_idx" ON "users"("deletedAt");

CREATE TABLE "user_profiles" (
  "userId" TEXT NOT NULL,
  "displayName" VARCHAR(80) NOT NULL,
  "handle" VARCHAR(30),
  "bio" VARCHAR(500),
  "avatarKey" VARCHAR(512),
  "locale" VARCHAR(5) NOT NULL DEFAULT 'en',
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "user_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "user_profiles_handle_key" ON "user_profiles"("handle");

CREATE TABLE "account_sessions" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "familyId" VARCHAR(64) NOT NULL,
  "userAgent" VARCHAR(512),
  "ipAddressHash" VARCHAR(128),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "revokedAt" TIMESTAMPTZ(3),
  "revokeReason" VARCHAR(80),
  CONSTRAINT "account_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "account_sessions_familyId_key" ON "account_sessions"("familyId");
CREATE INDEX "account_sessions_userId_revokedAt_expiresAt_idx" ON "account_sessions"("userId", "revokedAt", "expiresAt");
CREATE INDEX "account_sessions_expiresAt_idx" ON "account_sessions"("expiresAt");

CREATE TABLE "refresh_tokens" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "familyId" VARCHAR(64) NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "consumedAt" TIMESTAMPTZ(3),
  "revokedAt" TIMESTAMPTZ(3),
  "replacedById" TEXT,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refresh_tokens_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "account_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");
CREATE INDEX "refresh_tokens_familyId_createdAt_idx" ON "refresh_tokens"("familyId", "createdAt");
CREATE INDEX "refresh_tokens_sessionId_revokedAt_expiresAt_idx" ON "refresh_tokens"("sessionId", "revokedAt", "expiresAt");

CREATE TABLE "roles" (
  "id" TEXT NOT NULL,
  "key" VARCHAR(64) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "scope" "RoleScope" NOT NULL,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "roles_key_scope_key" ON "roles"("key", "scope");
CREATE TABLE "permissions" (
  "id" TEXT NOT NULL,
  "key" VARCHAR(120) NOT NULL,
  "description" VARCHAR(255) NOT NULL,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");
CREATE TABLE "role_permissions" (
  "roleId" TEXT NOT NULL,
  "permissionId" TEXT NOT NULL,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("roleId", "permissionId"),
  CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "role_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "user_roles" (
  "userId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "assignedBy" TEXT,
  CONSTRAINT "user_roles_pkey" PRIMARY KEY ("userId", "roleId"),
  CONSTRAINT "user_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "user_roles_roleId_idx" ON "user_roles"("roleId");

CREATE TABLE "creator_organizations" (
  "id" TEXT NOT NULL,
  "ownerUserId" TEXT NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "slug" VARCHAR(80) NOT NULL,
  "description" VARCHAR(500),
  "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "creator_organizations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_organizations_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "creator_organizations_slug_key" ON "creator_organizations"("slug");
CREATE INDEX "creator_organizations_ownerUserId_status_idx" ON "creator_organizations"("ownerUserId", "status");

CREATE TABLE "creator_memberships" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_memberships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_memberships_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "creator_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "creator_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "creator_memberships_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "creator_memberships_organizationId_userId_key" ON "creator_memberships"("organizationId", "userId");
CREATE INDEX "creator_memberships_userId_createdAt_idx" ON "creator_memberships"("userId", "createdAt");
CREATE INDEX "creator_memberships_organizationId_roleId_idx" ON "creator_memberships"("organizationId", "roleId");

CREATE TABLE "creator_invitations" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "invitedByUserId" TEXT NOT NULL,
  "emailNormalized" VARCHAR(320) NOT NULL,
  "roleId" TEXT NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "acceptedAt" TIMESTAMPTZ(3),
  "revokedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_invitations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "creator_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "creator_invitations_invitedByUserId_fkey" FOREIGN KEY ("invitedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "creator_invitations_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "creator_invitations_tokenHash_key" ON "creator_invitations"("tokenHash");
CREATE INDEX "creator_invitations_organizationId_status_expiresAt_idx" ON "creator_invitations"("organizationId", "status", "expiresAt");
CREATE INDEX "creator_invitations_emailNormalized_status_idx" ON "creator_invitations"("emailNormalized", "status");

CREATE TABLE "email_verification_tokens" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "consumedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "email_verification_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "email_verification_tokens_tokenHash_key" ON "email_verification_tokens"("tokenHash");
CREATE INDEX "email_verification_tokens_userId_expiresAt_idx" ON "email_verification_tokens"("userId", "expiresAt");

CREATE TABLE "password_reset_tokens" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "consumedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "password_reset_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "password_reset_tokens_tokenHash_key" ON "password_reset_tokens"("tokenHash");
CREATE INDEX "password_reset_tokens_userId_expiresAt_idx" ON "password_reset_tokens"("userId", "expiresAt");

CREATE TABLE "audit_logs" (
  "id" TEXT NOT NULL,
  "actorUserId" TEXT,
  "organizationId" TEXT,
  "action" VARCHAR(120) NOT NULL,
  "targetType" VARCHAR(80) NOT NULL,
  "targetId" VARCHAR(128),
  "metadata" JSONB,
  "ipAddressHash" VARCHAR(128),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "audit_logs_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "audit_logs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "creator_organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_actorUserId_createdAt_idx" ON "audit_logs"("actorUserId", "createdAt");
CREATE INDEX "audit_logs_organizationId_createdAt_idx" ON "audit_logs"("organizationId", "createdAt");
CREATE INDEX "audit_logs_targetType_targetId_createdAt_idx" ON "audit_logs"("targetType", "targetId", "createdAt");

-- Built-in organization roles and permissions are versioned with the migration.
INSERT INTO "permissions" ("id", "key", "description") VALUES
('perm_org_read', 'organization.read', 'View organization details'),
('perm_org_update', 'organization.update', 'Update organization details'),
('perm_members_read', 'organization.members.read', 'View organization members'),
('perm_members_manage', 'organization.members.manage', 'Invite, change roles and remove members'),
('perm_invites_manage', 'organization.invitations.manage', 'Create and revoke invitations'),
('perm_podcast_read', 'podcast.read', 'View organization podcasts'),
('perm_podcast_create', 'podcast.create', 'Create podcasts'),
('perm_podcast_update', 'podcast.update', 'Update podcasts'),
('perm_analytics_read', 'analytics.read', 'View creator analytics');
INSERT INTO "roles" ("id", "key", "name", "scope", "isSystem") VALUES
('role_org_owner', 'OWNER', 'Owner', 'ORGANIZATION', true),
('role_org_admin', 'ADMIN', 'Administrator', 'ORGANIZATION', true),
('role_org_editor', 'EDITOR', 'Editor', 'ORGANIZATION', true),
('role_org_analyst', 'ANALYST', 'Analyst', 'ORGANIZATION', true),
('role_super_admin', 'SUPER_ADMIN', 'Super administrator', 'GLOBAL', true);
INSERT INTO "role_permissions" ("roleId", "permissionId") VALUES
('role_org_owner','perm_org_read'),('role_org_owner','perm_org_update'),('role_org_owner','perm_members_read'),('role_org_owner','perm_members_manage'),('role_org_owner','perm_invites_manage'),('role_org_owner','perm_podcast_read'),('role_org_owner','perm_podcast_create'),('role_org_owner','perm_podcast_update'),('role_org_owner','perm_analytics_read'),
('role_org_admin','perm_org_read'),('role_org_admin','perm_org_update'),('role_org_admin','perm_members_read'),('role_org_admin','perm_members_manage'),('role_org_admin','perm_invites_manage'),('role_org_admin','perm_podcast_read'),('role_org_admin','perm_podcast_create'),('role_org_admin','perm_podcast_update'),('role_org_admin','perm_analytics_read'),
('role_org_editor','perm_org_read'),('role_org_editor','perm_podcast_read'),('role_org_editor','perm_podcast_create'),('role_org_editor','perm_podcast_update'),
('role_org_analyst','perm_org_read'),('role_org_analyst','perm_podcast_read'),('role_org_analyst','perm_analytics_read');

-- Enforce one pending invitation per normalized email and organization even under concurrent requests.
CREATE UNIQUE INDEX "creator_invitations_org_email_pending_key"
  ON "creator_invitations"("organizationId", "emailNormalized")
  WHERE "status" = 'PENDING';
