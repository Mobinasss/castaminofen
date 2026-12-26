# Phase 6 — Community and social architecture

## Product boundary

Phase 6 adds social audio interactions to the existing podcast/listener product. It is not a generic status-posting network. Core interactions are anchored to creators, podcasts, episodes, and playback time.

## Domain model

- `UserFollow`: directed, unique follower/following pair. Self-follow is rejected in the service and by a database check constraint.
- `UserBlock`: directed block pair. Blocking removes both directions of an existing follow relationship.
- `EpisodeComment`: timestamped comment with a seconds offset, soft deletion, one-level replies, and a snapshot of the source audio URL/revision.
- `EpisodeCommentLike`: unique user/comment relation.
- `EpisodeDiscussion`: a separately titled discussion attached to a point or interval in an episode.
- `DiscussionReply`: one-level reply tree within a discussion.
- `SocialNotification`: persisted notifications with deduplication key and per-recipient read state.
- `ModerationReport`: polymorphic report queue for users, comments, discussions, and discussion replies.
- `AvatarUpload`: short-lived, user-scoped upload grant with expected MIME type and byte size.

## Timestamp integrity

Comment and discussion anchors store `audioUrlSnapshot` and `audioSourceUpdatedAt`. The API returns `anchorCurrent`; the web client disables seeking when the current episode source no longer matches the anchor snapshot. Existing offsets are never silently shifted when a feed replaces its audio source. A future editorial migration tool may offer manual re-anchoring.

## Avatar upload lifecycle

1. Authenticated client requests a grant with MIME type and expected size.
2. API creates a random key under `avatars/<userId>/` and a five-minute S3-compatible POST policy.
3. The policy restricts the exact key, MIME type, and file size to 5 MB maximum.
4. Client uploads directly to the configured S3-compatible bucket using the returned form fields.
5. Client calls confirm; API performs a signed HEAD request and verifies actual content type and size before updating `UserProfile.avatarKey`.
6. Public profile image requests redirect to a short-lived signed GET URL. Removing an avatar clears the profile reference and attempts to delete the owned object.

The web browser must be allowed by the object store's CORS policy to POST from the configured web origin. `docker-compose.yml` configures the local origin; production CORS must be set to the deployed web origin only.

## Privacy and safety

- Profiles default to public; users may switch to private and independently hide activity.
- Private profiles are not returned by public profile and avatar endpoints, and cannot be followed in this release (follow requests/approval are not part of this phase).
- Block checks protect follow operations, profile/follower-list lookups when the viewer is authenticated, replies, and the feed. The legacy public catalog and anonymous public episode-comment reads remain public; they do not have viewer identity with which to suppress a blocked author. Blocking removes reciprocal follows.
- Reports are persisted as `PENDING`; this phase does not yet ship a moderator review console or automated enforcement. Do not represent a report as reviewed or resolved until an authorized moderation workflow updates it.
- User-generated text is length-limited and rendered as text, never trusted HTML.

## Feed and notifications

The dashboard feed is intentionally limited to published episodes from followed creator accounts. It is backed by persisted follows and published episode records. New-episode notifications are created in the same transaction that publishes a creator episode. Follow, comment-reply, comment-like, and discussion-reply notifications are persisted and individually markable as read.

## API surface

See `../api/phase-6-community-social.md` for routes, request bodies, and behavior.

## Operational notes

- Apply the additive Prisma migration before deploying the API.
- Regenerate Prisma Client after schema changes.
- Configure S3 endpoint, region, bucket, access key, secret, path-style behavior, and object-store CORS.
- Keep the bucket private; public profile images are served through short-lived signed redirects.
- The API uses the existing application throttler. Production deployments should move rate limiting to a shared store/gateway before horizontally scaling.
