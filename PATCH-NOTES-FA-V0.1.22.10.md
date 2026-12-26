# Castaminofen v0.1.22.10

## Dashboard, profile identity, responsive layout and navigation polish

- Reworked the mobile dashboard hero into a single-column layout with constrained typography and a centered, responsive hero-art element.
- Reworked the public home hero on narrow screens so its artwork participates in document flow instead of overlapping the copy.
- Reordered top-bar actions so the account/avatar control precedes notifications in DOM order (RTL places the avatar at the right; LTR places it at the left).
- Kept the authentication brand on `/brand/mobile-logo.png` (already present in the supplied base archive).
- Removed the duplicate avatar upload panel from `ProfileEditor`; avatar and cover management remains on the overlay edit controls in `ProfileSocial`.
- Removed the duplicate public-profile `listener-stats` block; follower/following counts remain in `profile-count-group`.
- Replaced follow, chat-request and block action labels with accessible icon-only buttons and hover/focus titles.
- Removed the separate Creator Studio profile editor. Studio now explicitly reuses the main account identity and links to Dashboard → Account for edits.
- Added dashboard query-tab initialization so the Studio identity link opens the Account tab.
- Improved profile media edit-menu stacking, viewport width constraints and RTL/LTR anchoring to prevent the popover being clipped off-screen.
- Added mobile width constraints for the account panel, dashboard hero and home hero. The existing glass-style mobile navigation and circular offline-download progress ring are retained from the supplied base archive.

## Validation

- ZIP archive integrity checked after packaging.
- No full Next.js build or browser/device test was run in this environment because pnpm and workspace dependencies are not installed here.
