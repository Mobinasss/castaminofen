# Phase 6 API — Community and social

All routes are under `/api/v1`. Authenticated routes require the existing bearer access token. Public profile and episode-community reads are unauthenticated. Standard response envelopes are unchanged.

## Profiles and avatar

| Method | Route | Auth | Purpose |
|---|---|---:|---|
| GET | `/profiles/:handle` | No | Public profile and follower/following counts; private profiles return 404 |
| GET | `/profiles/:handle/avatar` | No | Redirect to a short-lived signed image URL |
| GET | `/social/me/profile` | Yes | Read own profile/privacy settings, including for a private profile |
| PATCH | `/users/me/profile` | Yes | Update display name, public handle, and bio (existing account-profile API) |
| PATCH | `/social/me/privacy` | Yes | Update `visibility: PUBLIC\|PRIVATE` and/or `showActivity: boolean` |
| POST | `/social/me/avatar/upload-url` | Yes | Body `{ contentType, size }`; returns signed S3 POST URL and fields |
| POST | `/social/me/avatar/confirm` | Yes | Body `{ objectKey }`; verifies object metadata before profile update |
| DELETE | `/social/me/avatar` | Yes | Remove current avatar |

Avatar formats: JPEG, PNG, WebP. Maximum size: 5 MiB. Upload grants expire after five minutes. The API verifies the uploaded object's actual content type and size.

## Follows and blocks

| Method | Route | Auth | Purpose |
|---|---|---:|---|
| GET | `/social/users/:userId/follow-status` | Yes | Follow state and counts |
| GET | `/social/users/:userId/relationship` | Yes | Current viewer follow/block state |
| POST/DELETE | `/social/users/:userId/follow` | Yes | Follow/unfollow; self-follow and private profiles rejected |
| GET | `/social/users/:userId/followers` | Yes | Paginated follower list |
| GET | `/social/users/:userId/following` | Yes | Paginated following list |
| POST/DELETE | `/social/users/:userId/block` | Yes | Block/unblock; blocking removes both follow directions |

## Timestamped comments

| Method | Route | Auth | Purpose |
|---|---|---:|---|
| GET | `/social/episodes/:episodeId/comments` | No | Read top-level comments and a small reply preview |
| POST | `/social/episodes/:episodeId/comments` | Yes | Create comment or one-level reply |
| PATCH | `/social/comments/:commentId` | Yes | Edit own comment |
| DELETE | `/social/comments/:commentId` | Yes | Soft-delete own comment |
| POST/DELETE | `/social/comments/:commentId/like` | Yes | Like/unlike |

Create body: `{ "timestampSeconds": 125, "body": "...", "parentId": "optional-root-comment-id" }`. Timestamp is stored in integer seconds and checked against known episode duration. Replies are restricted to one level. Comments store source URL/revision snapshots; API returns `anchorCurrent` to prevent incorrect seeking after source replacement.

## Episode discussions

| Method | Route | Auth | Purpose |
|---|---|---:|---|
| GET | `/social/episodes/:episodeId/discussions` | No | List discussion topics and reply previews |
| POST | `/social/episodes/:episodeId/discussions` | Yes | Create a topic anchored to a point or interval |
| GET | `/social/discussions/:discussionId` | Yes | Read discussion with bounded reply tree |
| POST | `/social/discussions/:discussionId/replies` | Yes | Create one-level reply |

Create body: `{ "title": "...", "body": "...", "startSeconds": 90, "endSeconds": 180 }`. `endSeconds` is optional but cannot precede `startSeconds` or exceed known episode duration.

## Feed, notifications, and reports

| Method | Route | Auth | Purpose |
|---|---|---:|---|
| GET | `/social/feed` | Yes | New published episodes from followed creators |
| GET | `/social/notifications?unread=true` | Yes | Read persisted notifications |
| PATCH | `/social/notifications/:id/read` | Yes | Mark own notification as read |
| POST | `/social/reports` | Yes | Submit report for USER, COMMENT, DISCUSSION, DISCUSSION_REPLY |

Report body: `{ "targetType": "COMMENT", "targetId": "...", "reason": "spam", "details": "optional" }`. Duplicate open reports by the same reporter for the same target are rejected. Reports enter `PENDING`; moderator review tooling is deferred to Phase 7.
