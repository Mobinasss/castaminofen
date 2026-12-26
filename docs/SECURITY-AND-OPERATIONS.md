# Security and Operations

## Security controls

- `SUPER_ADMIN` and `PLATFORM_ADMIN` control social and network settings.
- Feature and network changes are audit logged.
- API validation is global; authorization is guard/decorator-based.
- Password and JWT secrets are environment-managed.
- Request bodies, auth headers, cookies, and secrets are redacted in logs.
- External HTTP discovery validates public URLs and blocks private/link-local targets.
- Production requires TLS database, Redis, storage, and HTTPS origins.

## Operations

- PostgreSQL and object storage require persistent volumes and backups.
- Redis requires persistent queue/cache behavior according to environment policy.
- Health checks must distinguish internal health from external provider health.
- Disable external egress by policy in `ISOLATED`; do not rely only on application checks.
