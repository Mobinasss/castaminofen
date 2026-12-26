# Phase 2 API contract — identity and creator teams

Base path: `/api/v1`. JSON is used for request and response bodies. Successful responses use `{ data, meta: { requestId, timestamp } }`; errors use `{ error: { code, message, details? }, meta: { requestId, timestamp } }`. Authenticated endpoints require `Authorization: Bearer <accessToken>`.

## Authentication

| Method | Path | Purpose | Security |
|---|---|---|---|
| GET | `/auth/csrf` | Issue double-submit CSRF cookie/token | Credentialed same-origin browser call |
| POST | `/auth/register` | Create user and profile | Origin allowlist, rate limited |
| POST | `/auth/login` | Authenticate and create session | Origin allowlist, rate limited |
| POST | `/auth/refresh` | Rotate refresh token | HttpOnly cookie + CSRF + Origin, rate limited |
| POST | `/auth/logout` | Revoke refresh-token family | HttpOnly cookie + CSRF + Origin |
| GET | `/auth/me` | Current user and organization memberships | Access JWT + active DB session |
| GET | `/auth/sessions` | List active sessions | Access JWT |
| DELETE | `/auth/sessions/:id` | Revoke one session | Access JWT + ownership check |
| POST | `/auth/change-password` | Change password and rotate current session | Access JWT + current password |
| PATCH | `/users/me/profile` | Update profile fields | Access JWT |

Register body:

```json
{
  "email": "listener@example.com",
  "password": "at-least-twelve-characters",
  "displayName": "Listener",
  "locale": "en"
}
```

Login body:

```json
{ "email": "listener@example.com", "password": "at-least-twelve-characters" }
```

Register/login responses include an `accessToken`, `expiresIn`, `sessionExpiresAt`, and a safe `user` object. The refresh token is never included in JSON. It is written to the HttpOnly cookie. The browser should call `/auth/csrf` after login/register to obtain the current CSRF value for later refresh/logout requests.

## Creator organizations

| Method | Path | Required permission |
|---|---|---|
| POST | `/organizations` | Authenticated user |
| GET | `/organizations` | Authenticated user; own memberships only |
| GET | `/organizations/:organizationId` | `organization.read` |
| PATCH | `/organizations/:organizationId` | `organization.update` |
| GET | `/organizations/:organizationId/members` | `organization.members.read` |
| POST | `/organizations/:organizationId/invitations` | `organization.invitations.manage` |
| POST | `/organizations/invitations/accept` | Authenticated user whose normalized email matches invitation |
| DELETE | `/organizations/:organizationId/invitations/:invitationId` | `organization.invitations.manage` |
| PATCH | `/organizations/:organizationId/members/:userId/role` | `organization.members.manage` |
| DELETE | `/organizations/:organizationId/members/:userId` | `organization.members.manage` |

Invitation role values are `ADMIN`, `EDITOR`, and `ANALYST`. OWNER is never assignable through invitation or ordinary role-change endpoints.

## Error behavior

Nest standard HTTP errors are returned with `statusCode`, `message`, and `error`. Validation errors are 400; invalid credentials/session are 401; missing scoped permission or CSRF/Origin mismatch are 403; uniqueness conflicts are 409; missing resources are 404; dependency readiness failures are 503.

## API documentation

Swagger UI: `/api/docs`  
OpenAPI JSON: `/api/openapi.json`
