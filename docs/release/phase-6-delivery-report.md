# Phase 6 delivery report — Community and social

**Status:** Implementation authored; local dependency-aware validation and runtime acceptance pending.

## Delivered scope

- Social graph: follow/unfollow, follower/following lists, relationship status, block/unblock, and automatic reciprocal-follow removal on block.
- Public listener profiles with editable display name/handle/bio, follower/following counts, avatar, profile visibility, and activity visibility.
- Secure avatar upload flow using an S3-compatible presigned POST policy. Only JPEG/PNG/WebP, exact object key, exact MIME type, and 5 MiB maximum are accepted. Upload confirmation verifies the object with HEAD before committing profile metadata.
- Timestamped episode comments and one-level replies; edit/delete own comments; likes and reply notifications.
- Separate episode discussion topics anchored to a timestamp or interval, with one-level replies and discussion detail endpoint.
- Audio source URL/revision snapshots. The API exposes stale-anchor state, and the web UI disables seeking for anchors whose source no longer matches the current episode.
- Dashboard social feed for new public episodes by followed creators, persisted notifications, read state, and new-episode notifications emitted during publishing.
- Report intake for users/comments/discussions/replies, with duplicate open-report protection and a persisted pending moderation queue.
- Persian/English user-facing copy for the newly added interaction components.

## Static verification

Executed in the delivery workspace:

- `node scripts/verify-foundation.mjs` — 13/13
- `node scripts/verify-phase2.mjs` — 31/31
- `node scripts/verify-phase3.mjs` — 12/12
- `node scripts/verify-phase4.mjs` — 12/12
- `node scripts/verify-phase5.mjs` — 16/16
- `node scripts/verify-phase6.mjs` — 17/17

A global TypeScript invocation was also used to detect parser diagnostics. No new TypeScript syntax diagnostics were found. Full type-check/build could not be completed in this workspace because workspace dependencies and generated Prisma Client are not installed here; this is not a successful build claim.

## Required local validation

Run from the project root on the development machine:

```bash
pnpm install
pnpm infra:up
pnpm db:generate
pnpm db:deploy
pnpm phase6:verify
pnpm --filter @castaminofen/api test
pnpm --filter @castaminofen/api build
pnpm --filter @castaminofen/web typecheck
pnpm --filter @castaminofen/web build
pnpm build
```

Then run the API and web app and verify the acceptance checklist below. `db:deploy` applies the additive Phase 6 migration; do not use `db push` as a substitute.

## Acceptance checklist

1. Register two users, assign handles, and publish an episode from a creator account.
2. Follow the creator from the second account; confirm the follow notification and new-episode feed behavior.
3. Play the episode, create comments at different positions, click a timestamp, and confirm the player seeks to the saved second.
4. Reply to a comment and a discussion; verify one-level nesting and persisted notification records.
5. Create a discussion with a start and end time; verify invalid ranges and timestamps beyond known duration are rejected.
6. Change the episode audio URL or source revision; verify old anchors are marked stale and cannot seek.
7. Upload a valid image and confirm the profile avatar; verify unsupported MIME types and files over 5 MiB are rejected.
8. Switch profile visibility to private; verify public profile/avatar reads return 404 and follow attempts are rejected. Verify own privacy settings remain accessible from the dashboard.
9. Block another user; verify reciprocal follows are removed and feed/relationship operations respect the block.
10. Submit a report and verify it is persisted with `PENDING` status.

## Explicit remaining work / limitations

- Moderator queue UI, review permissions, enforcement actions, and moderation audit workflow are Phase 7 scope. This phase only stores reports as `PENDING`.
- Private-account follow requests and approval are not included; private profiles cannot be followed.
- The feed currently lists new published episodes from followed creator accounts; it is not a general-purpose stream of every comment, reply, or user activity.
- Push/email notification delivery is not included; notifications are persisted and visible in the in-app dashboard.
- Block privacy is enforced in authenticated relationship/feed operations; the public catalog remains public by design. A future optional-auth public read layer can suppress blocked authors' public profile/comment visibility for signed-in viewers.
- Live PostgreSQL migration, MinIO upload, browser CORS, and full E2E tests were not run in this workspace.
- Production deployment must configure S3 bucket CORS for the exact web origin and keep the bucket private. Configure shared/distributed rate limiting before horizontal API scaling.
