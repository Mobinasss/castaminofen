import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const checks = [];
const check = (name, condition, detail = '') => checks.push({ name, passed: Boolean(condition), detail });
const read = async (path) => readFile(resolve(root, path), 'utf8').catch(() => '');
const exists = async (path) => stat(resolve(root, path)).then(() => true).catch(() => false);

const [schema, migration, authService, authController, guard, permissions, orgService, tokens, authClient, authStore, css, readme] = await Promise.all([
  read('apps/api/prisma/schema.prisma'), read('apps/api/prisma/migrations/20261210120000_identity_and_rbac/migration.sql'),
  read('apps/api/src/auth/auth.service.ts'), read('apps/api/src/auth/auth.controller.ts'),
  read('apps/api/src/common/guards/access-token.guard.ts'), read('apps/api/src/common/guards/permissions.guard.ts'),
  read('apps/api/src/organizations/organizations.service.ts'), read('packages/ui/src/tokens.css'),
  read('apps/web/src/lib/auth-api.ts'), read('apps/web/src/lib/auth-store.ts'),
  read('apps/web/src/app/globals.css'), read('README.md')
]);

for (const model of ['User', 'UserProfile', 'AccountSession', 'RefreshToken', 'Role', 'Permission', 'RolePermission', 'UserRole', 'CreatorOrganization', 'CreatorMembership', 'CreatorInvitation', 'EmailVerificationToken', 'PasswordResetToken', 'AuditLog']) {
  check(`Prisma model ${model}`, schema.includes(`model ${model} {`));
}
check('Migration creates identity tables and seeds built-in roles', migration.includes('CREATE TABLE "users"') && migration.includes('CREATE TABLE "creator_memberships"') && migration.includes("'OWNER'") && migration.includes("'ANALYST'"));
check('Argon2id password hashing is configured', authService.includes('argon2id') && authService.includes('memoryCost: 19456'));
check('Refresh tokens are hashed before persistence', authService.includes('sha256(rawRefreshToken)') && authService.includes('tokenHash: nextHash'));
check('Refresh rotation and replay revocation exist', authService.includes('isolationLevel: \'Serializable\'') && authService.includes('refresh_reuse_detected'));
check('Refresh cookie and CSRF double-submit protections exist', authController.includes('httpOnly: true') && authController.includes('assertCsrf') && authController.includes('assertTrustedOrigin'));
check('Access JWT checks live database session state and carries no profile PII', guard.includes('jwtVerify') && guard.includes('accountSession.findFirst') && guard.includes('revokedAt: null') && !guard.includes('payload.email'));
check('Organization authorization is permission- and membership-scoped', permissions.includes('creatorMembership.findUnique') && permissions.includes('required.every') && permissions.includes('creatorOrganization.findFirst') && permissions.includes('rolePermission.findMany'));
check('Owner and administrator escalation boundaries exist', orgService.includes('Only the owner can invite administrators') && orgService.includes('Only the owner can assign administrator role') && orgService.includes('owner cannot be removed'));
check('API uses response envelope, request IDs and Pino logging', (await read('apps/api/src/main.ts')).includes('pinoHttp') && await exists('apps/api/src/common/http/response-envelope.interceptor.ts') && await exists('apps/api/src/common/http/api-exception.filter.ts') && await exists('apps/api/src/common/http/request-id.middleware.ts'));
check('Swagger and global DTO validation are configured', (await read('apps/api/src/main.ts')).includes('SwaggerModule.setup') && (await read('apps/api/src/main.ts')).includes('forbidNonWhitelisted: true'));
check('Vitest unit tests are present', await exists('apps/api/src/common/security/crypto.spec.ts') && await exists('apps/api/src/auth/auth.service.spec.ts') && await exists('apps/api/src/auth/jwt.service.spec.ts') && await exists('apps/api/src/common/guards/permissions.guard.spec.ts') && await exists('apps/web/src/lib/auth-store.spec.ts'));
check('Web access token storage is in-memory (no persistent web storage)', authStore.includes('zustand') && !authClient.includes('localStorage') && !authClient.includes('sessionStorage'));
check('Supplied brand palette is present', tokens.includes('--color-primary: #776CFE') && tokens.includes('--color-accent-green: #00EA99') && tokens.includes('--surface-canvas: #060814') && await exists('brand-assets/tokens.source.css'));
check('Supplied Castaminofen logo, mascot and PWA assets exist', await Promise.all(['apps/web/public/brand/logo.png','apps/web/public/brand/mascot.png','apps/web/public/brand/headphones-icon.png','apps/web/public/icon-192.png','apps/web/public/icon-512.png','apps/web/src/app/favicon.ico'].map(exists)).then((items) => items.every(Boolean)));
check('Web auth routes exist for locale routing', await exists('apps/web/src/app/[locale]/login/page.tsx') && await exists('apps/web/src/app/[locale]/register/page.tsx'));
check('Product is rebranded in the root documentation', readme.includes('Castaminofen') && !readme.includes('Auralis'));
check('Theme tokens are consumed by the web app', css.includes('@castaminofen/ui/tokens.css'));

for (const item of checks) process.stdout.write(`${item.passed ? 'PASS' : 'FAIL'} ${item.name}${item.detail ? ` — ${item.detail}` : ''}\n`);
const passed = checks.filter((item) => item.passed).length;
process.stdout.write(`\n${passed}/${checks.length} Phase 2 static checks passed.\n`);
if (passed !== checks.length) process.exitCode = 1;
