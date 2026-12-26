# Castaminofen v0.1.22.6 — account mobile layout and avatar recovery

- Fixed mobile account-tab media controls: avatar/cover actions now use a two-column responsive grid so labels do not collapse into narrow vertical columns or force horizontal page scrolling.
- Account menu now requests the signed-in user's canonical profile data and resolves the latest avatar URL even when the auth bootstrap payload does not include `avatarKey`.
- Moved the public profile avatar image's load-error handling into a dedicated Client Component. This removes the Next.js Server-to-Client event-handler serialization error and preserves the initials fallback when the image fails.

Validation: source-level inspection and archive integrity check. A full Next.js build was not run because workspace dependencies are not installed in this environment.
