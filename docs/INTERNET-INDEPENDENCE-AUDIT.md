# Internet Independence Audit

Status date: 2026-12-26

This is an evidence-based inventory of the initial implementation. It does not claim offline completeness until the isolation tests are executed.

## External dependency inventory

| Service | Code location | Global internet dependency | Criticality | Internal alternative | Offline behavior | Removability |
|---|---|---|---|---|---|---|
| Apple Podcasts Search | `apps/worker/src/discovery/providers/apple-podcasts.ts` | iTunes Search API | Optional discovery | PostgreSQL + imported RSS data | Discovery unavailable; existing content remains available | Can be disabled; not removed from code until adapter migration |
| Podcast Index | `apps/worker/src/discovery/providers/podcast-index.ts` | `api.podcastindex.org` credentials/API | Optional discovery | PostgreSQL + RSS providers | Discovery unavailable | Disabled by default |
| Shenoto | `apps/worker/src/discovery/providers/shenoto.ts` | Public Shenoto HTTP catalog/search/RSS | Optional discovery/import | Local RSS/DB/import | Discovery unavailable; imported data remains | Disable provider |
| Dotcast | `apps/worker/src/discovery/providers/dotcast.ts` | Public Dotcast HTTP catalog/search/RSS | Optional discovery/import | Local RSS/DB/import | Discovery unavailable; imported data remains | Disable provider |
| RSS and enclosure HTTP sources | `apps/worker/src/rss/feed-processor.ts`, `apps/worker/src/discovery/secure-http.ts` | Third-party RSS/CDN/media URLs | Imported content/media | Store imported files internally | Existing local files remain; refresh fails | Remove only after internal ingestion |
| Google Fonts | `apps/web/src/app/globals.css` | Google Fonts CSS | Low (visual only) | System/local font assets | Page styling may fail | **Remove immediately** |
| Pippa/Transistor artwork hosts | `apps/web/next.config.ts` | External image CDNs | Low/Medium | Proxy/import images into local storage | External artwork unavailable | Remove by localizing artwork |
| External artwork/audio URLs | Database RSS fields and Next image configuration | Third-party object hosts | Medium | MinIO/object storage and internal URL rewrites | Existing external URLs can break | Import and migrate |
| PostgreSQL | `docker-compose.yml`, API | Not global in local topology | Critical | Local PostgreSQL | Core unavailable if database unavailable | No |
| Redis | `docker-compose.yml`, API/worker | Not global in local topology | Critical cache/queue | Local Redis or degraded cache | Cache loss should not stop reads/writes | Optional if cache is not single point |
| BullMQ | API/worker | Redis-backed, not global | Critical async jobs | Redis queue/internal worker | Jobs remain; worker recovery processes queue | No |
| MinIO/S3 | `docker-compose.yml`, API | Internal object storage | Critical media storage | Managed local disk/S3 | New uploads unavailable; existing disk/object data remains | No |
| Local authentication | `apps/api/src/auth` | None | Critical | Argon2, JWT, PostgreSQL, Redis | Continues internally | No |
| TLS/public DNS | API deployment | Public/internal certificate and DNS infrastructure | Critical at deployment edge | Internal CA and internal DNS | National network can use internal DNS/CA | External DNS not required by core |

## Build/runtime dependencies

- pnpm workspace and lockfiles are present; a cold build still requires packages in the package cache or internal package registry.
- Node 22.12+, pnpm 10.32.1, Docker images, Prisma engines, Sharp native binaries, and OS packages must be staged for offline deployment.
- Docker Compose pins PostgreSQL 17 and Redis 7, but MinIO uses an unpinned `latest` tag and must be pinned for production.
- Prisma migrations and generated client must be included with offline deployment artifacts.
- Frontend bundle is local but Google Fonts is an external runtime CSS dependency.
- External provider SDK count: no third-party payment, email, SMS, OAuth, analytics, captcha, or error-tracking SDK is currently detected.

## Audit result

- External providers are currently discovery/import and optional RSS dependencies.
- The core database, cache, auth, API, and object storage can be configured as internal services.
- Complete offline proof is NOT VERIFIED until the project is run with global egress blocked.
