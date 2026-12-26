# Social Feature Control

## Configuration model

The master key is `social.interactions.enabled`. Individual settings use `social.<feature>.enabled`.

Missing settings default to enabled for backward compatibility. The master switch is read independently, and every feature also inherits the master switch.

Dependencies are enforced in `SocialFeatureService`:

- `replies` depends on `comments`
- `group_membership`, `group_posts`, `group_invites`, `group_management`, `group_rules`, and `group_reports` depend on `groups`
- `group_posts` also depends on `group_membership`
- `group_discussions` depends on `groups`
- `discussion_replies` and `group_likes` depend on `group_discussions`
- messaging extras depend on `messaging`
- `messaging_notifications` depends on `messaging` and `notifications`
- social feed activity features depend on `social_feed`

## Backend enforcement

`RequireSocialFeature` plus `SocialFeatureGuard` is the centralized mutation boundary. Disabled operations return HTTP 503 with:

```json
{
  "error": {
    "code": "FEATURE_DISABLED",
    "message": "این قابلیت در حال حاضر غیرفعال است.",
    "feature": "comments"
  }
}
```

Existing records are never deleted. Disabled state only rejects new mutations.

## Admin API

- `GET /api/v1/admin/social/features`
- `PATCH /api/v1/admin/social/features`
- `GET /api/v1/social/features` (public UI status)

Updates require `SUPER_ADMIN` or `PLATFORM_ADMIN`, and create an `admin.social_feature_updated` audit record containing previous value, current value, reason, and actor.
