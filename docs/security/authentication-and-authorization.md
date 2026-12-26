# Castaminofen — Authentication and authorization security model

## Session model

- Access credentials are signed HS256 JWTs with a 10-minute lifetime, explicit issuer (`castaminofen-api`), audience (`castaminofen-web`), and only `sub`/`sid` identity/session claims (no email or other profile PII).
- Access tokens are returned in the JSON response and held in the web application's in-memory Zustand store. They are not written to localStorage, sessionStorage, or IndexedDB.
- Refresh credentials are 48-byte cryptographically random opaque values. Only SHA-256 digests are persisted. The raw refresh value is held in an HttpOnly, SameSite=Lax cookie scoped to `/api/v1/auth`.
- Each browser/device session has a token family. Refresh is single-use rotation inside a Serializable database transaction. A consumed-token replay revokes the family and its session.
- The API checks the backing session and user status on every authenticated request. Revocation therefore takes effect immediately, rather than waiting for the JWT expiry.
- Session lifetime is 30 days, sliding on successful refresh. Access-token lifetime is 10 minutes.

## CSRF and browser boundary

- Cookie-authenticated refresh and logout require a double-submit CSRF value: a readable `castaminofen_csrf` cookie and matching `X-CSRF-Token` header.
- Cookie-issuing register/login and cookie-authenticated mutations enforce an exact Origin allowlist from `WEB_ORIGIN` (include the API docs origin only if Swagger UI is allowed to exercise cookie-authenticated flows).
- CORS is credentialed and restricted to the configured origins. Do not use wildcard origins with credentials.
- Production cookies use `Secure`; the refresh cookie is always `HttpOnly`, and cookie domain is intentionally not widened.

## Passwords and account lifecycle

- Passwords are hashed with Argon2id (19 MiB memory, 2 iterations, parallelism 1). Plaintext passwords are never persisted or logged.
- Registration and password changes require 12–128 characters. Login failures use a generic credential error and a dummy Argon2 verification path for unknown emails to reduce account-enumeration timing differences.
- Changing a password revokes all existing sessions and refresh-token families, then creates a fresh session for the current browser.
- Suspended and soft-deleted accounts cannot authenticate.
- Email verification and password-reset token tables are reserved in the schema. Delivery and verification/reset endpoints are not enabled until a transactional email provider and abuse controls are configured. Accounts currently receive `emailVerificationRequired: true`. In production, creator-organization creation, invitation creation and invitation acceptance are blocked for unverified accounts; those team flows remain unavailable until email verification is wired end-to-end.

## Organization authorization

- A creator organization owns creator resources. Users access it through a unique organization membership with a scoped role.
- Built-in roles: OWNER, ADMIN, EDITOR, ANALYST. OWNER is created with the organization and cannot be removed or reassigned through ordinary member-role endpoints.
- Permissions are normalized in `permissions` and `role_permissions`, not hard-coded as frontend visibility rules.
- The permission guard resolves membership and role permissions from PostgreSQL for each scoped request. It also checks that the organization is active and not soft-deleted.
- Only OWNER can invite, promote, demote, or remove ADMIN users. ADMIN can manage non-owner/non-admin members.
- Invitation tokens are random, hashed at rest, single-use, email-bound, and expire after seven days. In development the raw token is returned to enable local acceptance tests. In production the endpoint reports `delivery: not_configured`; no invitation is claimed to have been emailed.

## Audit and privacy

- Security-sensitive actions (registration, login, logout, password changes, session revocation, organization changes, invitations, membership changes) create audit records.
- IP addresses are not stored directly. A keyed HMAC digest is stored when `IP_HASH_SECRET` is configured.
- User agent strings are length-limited. Never include access tokens, refresh tokens, passwords, invitation tokens, or CSRF values in logs or audit metadata.
- Account/session/token records should be retained only as long as needed for security, support, and applicable legal obligations. A jurisdiction-specific retention schedule remains an operational/legal decision.

## Production blockers before public launch

1. Configure a production secret manager and independent random secrets (at least 32 bytes) for `JWT_ACCESS_SECRET` and `IP_HASH_SECRET`; rotate development credentials.
2. Configure transactional email delivery, email verification, password reset and invitation delivery. Until then, these workflows are intentionally incomplete and team-workspace creation/acceptance is fail-closed in production.
3. Replace in-memory throttling with a shared Redis-backed throttler/store for multi-instance deployments; add per-account and per-IP risk controls and alerting.
4. Configure HTTPS, exact production `WEB_ORIGIN`, trusted reverse-proxy settings, backups, restore drills, database TLS, and secret rotation.
5. Add privacy/legal review for account deletion, audit retention, data export and incident response.
6. Add external security review and automated dependency/SBOM scanning before production.
