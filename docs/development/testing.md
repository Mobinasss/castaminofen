# Testing strategy

## Static project checks

```bash
node scripts/verify-foundation.mjs
node scripts/verify-phase2.mjs
```

These checks validate repository structure, brand integration, migration presence and selected security invariants. They do not prove runtime correctness.

## API unit tests

Run with `pnpm --filter @castaminofen/api test` after installing dependencies and generating Prisma Client. Current suites cover:

- cryptographic token generation, SHA-256 and constant-time equality helper behavior;
- JWT issuer, audience, subject/session claims and ten-minute expiry;
- login success, generic invalid-credential behavior and suspended-account rejection;
- refresh rotation and consumed-token replay family revocation;
- organization permission resolution and denial cases.

## Web unit tests

Run with `pnpm --filter @castaminofen/web test`. Current suites cover the in-memory authentication store, credential clearing and bootstrap readiness.

## Integration / end-to-end gates still required

- Apply the Phase 2 migration to a clean PostgreSQL 17 database and verify `prisma migrate status`.
- Register, login, refresh, replay, logout, change password and revoke current/other session through HTTP.
- Verify cookies, Origin allowlist, CSRF failures, CORS preflight and response/error envelopes in a real browser.
- Create an organization, invite and accept a member, then verify every role boundary including attempted ADMIN escalation and owner removal.
- Verify Pino redaction in captured logs; assert no password, bearer, cookie, refresh, invitation or CSRF token is emitted.
- Run full TypeScript typecheck, ESLint, Prettier check, unit tests, production builds and browser E2E.
- Test migration rollback/restore strategy against a disposable database and verify backup recovery.

No runtime, database or browser test is considered passed until the command or test actually executes in an environment with the pinned dependencies and services.
