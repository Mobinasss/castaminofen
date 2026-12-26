# Phase 10 — Social Network API

All `/social/*` routes below require a valid access token unless stated otherwise. Responses use the global `{ data }` envelope.

## Posts

| Method | Route | Purpose |
|---|---|---|
| POST | `/social/posts` | Publish a text post; optionally attach one published episode or podcast. |
| GET | `/social/posts/feed?cursor=` | Personalized, stable cursor-paginated post feed. |
| GET | `/social/posts/:postId` | Read a visible post and viewer interaction state. |
| PATCH | `/social/posts/:postId` | Edit the author's own post body. |
| DELETE | `/social/posts/:postId` | Soft-delete the author's own post. |
| POST / DELETE | `/social/posts/:postId/like` | Like or unlike. |
| POST / DELETE | `/social/posts/:postId/repost` | Repost or undo repost. |
| GET | `/social/posts/:postId/comments` | List top-level comments and one-level replies. |
| POST | `/social/posts/:postId/comments` | Create a comment or one-level reply (`parentId`). |
| GET | `/social/users/:userId/posts?cursor=` | Read activity subject to profile privacy and block rules. |
| POST | `/social/reports` | Report a post with `targetType: POST` or post comment with `POST_COMMENT`. |

## Public profile activity

`GET /profiles/:handle/posts?cursor=` is public and returns only public activity when the profile is public and `showActivity` is enabled. Private profiles and hidden activity return not found.

## Episode search for composer

`GET /catalog/episodes/search?q=` returns up to ten published public episodes. Search terms shorter than two characters return an empty result.

## Create post payload

```json
{
  "body": "This moment in the episode made me think...",
  "episodeId": "existing-episode-id",
  "timestampSeconds": 245,
  "visibility": "PUBLIC"
}
```

Attach either `episodeId` or `podcastId`, never both. `timestampSeconds` is valid only with `episodeId`, must be non-negative, and cannot exceed a known episode duration. The web composer currently supports episode attachment; podcast attachment remains API-capable for a later UI iteration.

## Feed cursor and visibility

The opaque cursor encodes both `createdAt` and `id`; the feed orders by both fields descending and applies a compound keyset predicate. The endpoint returns at most 20 posts and a nullable `nextCursor`.

The feed includes the current user's own posts and posts from followed users. `FOLLOWERS` posts are visible only to the author and followers. Mutually blocked users are excluded. Deleted, suspended, deleted-account, and hidden-activity authors are not returned to other users. Public profile activity is additionally constrained by profile visibility.

## Moderation semantics

A report is persisted with `PENDING` status and audit metadata. Report submission does not hide content, resolve a report, or imply moderator review.
