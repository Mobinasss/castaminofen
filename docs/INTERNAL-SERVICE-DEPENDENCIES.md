# Internal Service Dependencies

| Service | Internal endpoint/configuration | Purpose | Failure treatment |
|---|---|---|---|
| PostgreSQL | `DATABASE_URL` | Source of truth | Core unavailable; do not report writes successful |
| Redis | `REDIS_URL` | Cache, throttling, queues | Cache degraded; queue health alerted |
| MinIO/S3 | `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT` | Media/object storage | Upload failure explicit; existing objects remain |
| Next.js | `NEXT_PUBLIC_API_BASE_URL` | UI | Build assets must be local |
| NestJS | API base/Origin allowlist | API | Internal DNS and TLS required |
| BullMQ worker | Redis | RSS/notification jobs | Jobs remain retriable |

External discovery providers are not critical dependencies.
