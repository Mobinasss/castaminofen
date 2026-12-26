# Castaminofen v0.1.21 — Player, Offline Listening, Navigation & Profile Fixes

## Player and playlists
- Added a multi-select Add to Playlist flow to the expanded global player and episode cards.
- Users can create a private playlist from the same picker and add the episode to multiple playlists.
- Long player titles and metadata now remain on a single line and use an animated ticker instead of ellipsis.
- Added an animated waveform placeholder while waveform generation is pending. This is a loading visualization, not fabricated audio amplitude data.

## Offline listening
- Added a download control directly to every episode card, including the podcast episode list.
- The control resolves the canonical audio URL from the public episode endpoint and stores the audio through the existing PWA service-worker cache.
- Added an Offline downloads shortcut to the profile/account menu, anchored to the offline section in the Library.

## Navigation and discovery
- Updated the authenticated mobile bottom bar to Home, Community, Studio and Profile; removed the extra More/ellipsis item.
- Explore, Library, Groups, Messages and Studio remain reachable from the account menu (Explore and Library are no longer in the authenticated bottom bar).
- Reduced header notification/search control sizing while preserving usable touch targets.
- Unified search now normalizes common Persian/Arabic character variants and matches multi-word partial terms across public podcasts, episodes, profiles and groups.

## Podcast and profile presentation
- Podcast artwork is displayed above the podcast text and enlarged.
- Owner-only avatar/cover management controls are no longer shown on the public profile page; they remain available in the dashboard account panel.
- Cover upload/removal now refreshes the route instead of reloading the browser, so the selected dashboard tab is preserved. The dashboard also shows a cover preview after upload.

## Validation and operational notes
- TypeScript/TSX syntax transpilation passed for all directly modified TypeScript files.
- Full dependency-aware typecheck, lint, production build, database migration and browser end-to-end tests were not run because project dependencies and runtime services are not installed/available in this environment.
- Real waveform data still requires the audio-waveform worker, FFmpeg/FFprobe, PostgreSQL, Redis and outbound access to podcast audio hosts as described in `docs-WAVEFORM-AND-PLAYLIST.md`.
- Offline downloads are subject to the existing production-PWA/service-worker requirement and to cross-origin audio host CORS/cache behavior.
