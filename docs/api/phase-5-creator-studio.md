# Creator Studio API

All routes below require a valid bearer access token. Organization-scoped routes additionally enforce the organization membership and the named permission server-side.

| Method | Route | Permission | Purpose |
|---|---|---|---|
| GET | `/organizations/:organizationId/studio/overview` | `analytics.read` | Organization podcast/episode and persisted listening checkpoint aggregates |
| GET | `/organizations/:organizationId/studio/podcasts` | `podcast.read` | Organization-owned podcasts, including drafts |
| GET | `/organizations/:organizationId/studio/episodes` | `podcast.read` | Organization-owned episodes, including drafts |
| PATCH | `/organizations/:organizationId/studio/episodes/:episodeId` | `podcast.update` | Update episode fields and publish/unpublish |
| DELETE | `/organizations/:organizationId/studio/episodes/:episodeId` | `podcast.update` | Delete an organization-owned episode |
| POST | `/organizations/:organizationId/podcasts` | `podcast.create` | Create a draft podcast |
| PATCH | `/organizations/:organizationId/podcasts/:podcastId` | `podcast.update` | Update podcast metadata and status |
| POST | `/organizations/:organizationId/podcasts/:podcastId/episodes` | `podcast.update` | Create a draft episode |

All successful responses use the standard `{ data, meta }` API envelope. Publishing an episode requires an audio URL. Public catalog queries continue to exclude drafts and non-public podcasts.
