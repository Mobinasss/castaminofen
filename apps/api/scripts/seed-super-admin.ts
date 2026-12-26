import 'reflect-metadata';
import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { argon2id, hash } from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const DEFAULT_NAME = 'Rmin';
const DEFAULT_EMAIL = 'rmin.alborzi@gmail.com';
// Argon2id hash of the initial password supplied by the platform owner.
// The plaintext password is deliberately not stored in the repository.
const INITIAL_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$W1obfDf9FCrzr3vT2HTHeQ$1Tfglt8/epTD/Hl2ZQ/oegHTlqkod5lyTJ68uLX/TdU';

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required. Configure it in the repository root .env file.');
  }

  const displayName = (process.env.SUPER_ADMIN_NAME ?? DEFAULT_NAME).trim();
  const email = (process.env.SUPER_ADMIN_EMAIL ?? DEFAULT_EMAIL).trim();
  const emailNormalized = email.toLowerCase();
  if (!displayName || !emailNormalized || !emailNormalized.includes('@')) {
    throw new Error('SUPER_ADMIN_NAME and SUPER_ADMIN_EMAIL must contain valid values.');
  }

  // Optional override is only used when creating a brand-new account.
  // Existing accounts keep their current password; use the authenticated password-change flow.
  const configuredPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (process.env.NODE_ENV === 'production' && !configuredPassword) {
    throw new Error('SUPER_ADMIN_PASSWORD must be supplied through the production secret manager for the initial bootstrap.');
  }
  const passwordHash = configuredPassword
    ? await hash(configuredPassword, {
        type: argon2id,
        memoryCost: 19_456,
        timeCost: 2,
        parallelism: 1,
      })
    : INITIAL_PASSWORD_HASH;

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const role = await tx.role.findUnique({
        where: { key_scope: { key: 'SUPER_ADMIN', scope: 'GLOBAL' } },
        select: { id: true },
      });
      if (!role) {
        throw new Error('SUPER_ADMIN/GLOBAL role is missing. Run database migrations first.');
      }

      let user = await tx.user.findUnique({ where: { emailNormalized } });
      let created = false;
      if (!user) {
        user = await tx.user.create({
          data: {
            email,
            emailNormalized,
            passwordHash,
            status: 'ACTIVE',
            profile: { create: { displayName, locale: 'fa' } },
          },
        });
        created = true;
      } else {
        if (user.status !== 'ACTIVE' || user.deletedAt) {
          throw new Error(
            `An account for ${emailNormalized} exists but is not active. Resolve its status explicitly before granting administrator access.`,
          );
        }
        await tx.userProfile.upsert({
          where: { userId: user.id },
          create: { userId: user.id, displayName, locale: 'fa' },
          update: { displayName },
        });
      }

      const existingAssignment = await tx.userRole.findUnique({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        select: { userId: true },
      });
      if (!existingAssignment) {
        await tx.userRole.create({
          data: { userId: user.id, roleId: role.id, assignedBy: user.id },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: user.id,
            action: 'admin.super_admin_granted',
            targetType: 'user',
            targetId: user.id,
            metadata: { role: 'SUPER_ADMIN', scope: 'GLOBAL', method: 'bootstrap_seed' },
          },
        });
      }

      return { userId: user.id, email: user.email, created, roleAssigned: !existingAssignment };
    }, { isolationLevel: 'Serializable' });

    console.log(
      `${result.created ? 'Created' : 'Found'} super-admin account ${result.email}; ` +
        `${result.roleAssigned ? 'granted' : 'already has'} SUPER_ADMIN/GLOBAL.`,
    );
    console.log('The account is stored in PostgreSQL and survives application restarts while its database volume is retained.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Super-admin bootstrap failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
