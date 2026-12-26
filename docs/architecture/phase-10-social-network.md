# Phase 10 — Audio-first social network (product and implementation scope)

## Product decision

Castaminofen's social layer is a hybrid of an X-style activity feed and Reddit-style topic discussions, with podcast creators, podcasts, episodes, audio clips, and listening activity as its primary objects. It must not become a generic text-first social network.

## What already exists in this repository

Phase 6 has already authored the following foundations:

- User follow/unfollow, follower/following lists, blocking, and public/private profile settings.
- Timestamped episode comments, one-level replies, comment likes, and source-revision-aware playback anchors.
- Episode discussion topics anchored to a timestamp or interval, with replies.
- Persisted social notifications and report intake.
- An authenticated `/social/feed` API that currently returns published episodes from followed creators.
- A small dashboard feed component that displays those followed-creator episodes.

These foundations should be reused. Do not duplicate their tables, routes, or components.

## Product experience for this phase

### 1. Main social feed

A dedicated localized `/[locale]/community` page, linked from desktop and mobile navigation, with:

- A chronological feed of followed users and creators.
- Feed entries for a new episode, a shared podcast/episode, a short audio excerpt, and a text-led thought attached to an optional podcast or episode.
- Each entry identifies its author and linked audio context; clicking audio context opens the episode or podcast.
- Like, comment/reply, share/repost, save, and report actions where supported by the API.
- Pagination/infinite loading with stable cursors; no unbounded fetch-all behavior.
- Clear empty, loading, retry, and signed-out states.

### 2. Composer

An authenticated composer supporting:

- Short text posts.
- Attaching one existing podcast or episode.
- Sharing a timestamp/deep link into an episode.
- Optional audio clip attachment only after upload/storage constraints and moderation are defined.
- Draft validation, character limits, and clear publish feedback.

Do not add arbitrary video uploads in this phase. Video support is a separate product and storage decision.

### 3. Reddit-style discussion spaces

Reuse `EpisodeDiscussion` as the first discussion primitive. Add discovery and organization around episode discussions:

- Browse discussions attached to an episode.
- Sort by newest and activity; score-based ranking is deferred until voting semantics are explicitly defined.
- Topic title, body, optional time range, reply count, and author.
- One-level reply limit remains unless a separate migration and UX decision is approved.

Do not introduce general-purpose subreddits/communities in the first delivery. Evaluate them after feed and episode discussion usage is measured.

### 4. Profile activity

A public profile should show creator/listener identity, follow state, and an activity tab. Respect private-profile and `showActivity` settings on every API read. Blocked users must not leak into personalized feed or activity results.

### 5. Notifications and safety

Reuse persisted notification records. Add notification types only alongside the corresponding transactionally persisted action. Reports remain pending until the existing moderator review workflow is implemented; never claim an item was moderated merely because it was reported.

## Backend work required (not yet implemented by this document)

Before UI work is considered complete, inspect the current Prisma schema and API conventions, then design additive migrations for:

- `SocialPost`: author, text body, optional attached podcast/episode, optional episode timestamp, visibility, created/updated/deleted timestamps.
- `SocialPostLike`: unique user/post relation.
- `SocialPostRepost`: unique user/post relation, if repost semantics are approved.
- Optional `SocialPostBookmark` only if a saved-post experience is included.

Required API capabilities:

- Create, list, edit, and soft-delete own posts.
- Cursor-paginated personalized feed using follow relationships and visibility/block rules.
- Like/unlike; repost/unrepost only if shipped.
- Post detail and comments/replies, reusing existing comment models only if their domain constraints fit. Do not overload `EpisodeComment` with non-episode posts.
- Rate limits, ownership checks, validation, duplicate-action constraints, and report targets for new post entities.

All schema changes must be additive, have a Prisma migration, regenerate Prisma Client, and include service/API tests. Avoid destructive resets and `prisma db push` as a migration substitute.

## Acceptance criteria

1. A user can publish a text post and attach an existing episode.
2. A second user following the author sees the post in a cursor-paginated feed.
3. A user can open the attached episode and, when present, seek to the referenced timestamp.
4. Like/unlike and supported repost actions persist and remain correct after reload.
5. Author-only edit/delete permissions are enforced server-side.
6. Private profiles, hidden activity, blocks, and deleted posts are respected by feed and profile endpoints.
7. Feed loading, empty, network failure, and anonymous states are usable in Persian and English.
8. The existing episode comments, discussions, playback, and creator publishing flows continue to pass regression tests.

## Explicitly out of scope

- General-purpose communities/subreddits.
- Direct messages and group chat.
- Live audio rooms or streaming.
- Arbitrary video uploads and video hosting.
- Algorithmic engagement ranking, recommendations, trending scores, and ads.
- Push/email delivery beyond the existing in-app notification persistence.

## Delivery order

1. Schema and API design review; confirm visibility and repost semantics.
2. Additive Prisma migration and backend services/tests.
3. Dedicated feed and composer UI using the new API.
4. Profile activity and notification integration.
5. Persian/English responsive QA, accessibility, moderation and regression testing.
