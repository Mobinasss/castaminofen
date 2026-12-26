# 01.zip Visual Reference Adaptation

**Date:** 2026-12-23  
**Target:** Castaminofen web application  
**Reference:** `01.zip`  
**Implementation type:** Presentation-layer adaptation; existing application behavior retained.

## 1. Scope and source review

The project archive was reviewed against the reference archive.

The current application in `audio-platform-github.zip` uses a Next.js App Router structure with React 19, Tailwind CSS 4, locale-aware routes, and existing feature components. The reference project uses a different routing and workspace implementation. Its page components and routing code were therefore not copied into the production application.

The adaptation uses the reference's visual language:
- A structured desktop shell with a distinct side navigation and top header.
- Clear page-heading hierarchy and editorial spacing.
- Rounded, restrained content surfaces and cards.
- More deliberate card proportions, image treatment, hover states, and action placement.
- A consistent treatment for forms, dialogs, status surfaces, and dashboard panels.
- Responsive behavior for compact desktop, tablet, and mobile layouts.
- Reduced-motion handling and visible keyboard focus treatment.

## 2. Color preservation

No existing theme token values were changed. The new presentation layer references the application's existing variables, including its current primary color, surface, border, text, muted, and shadow tokens.

The reference's palette was intentionally not copied. The current Castaminofen light/dark theme configuration remains the source of truth for colors.

## 3. Files changed

| File | Change |
|---|---|
| `apps/web/src/app/globals.css` | Added one import for the new visual adaptation stylesheet. Existing theme declarations and component styles remain unchanged. |
| `apps/web/src/app/design-reference.css` | Added reference-inspired layout, spacing, surface, card, control, and responsive overrides. |
| `docs/ui/01-visual-reference-adaptation.md` | Added this implementation and verification report. |

No React component, route, API, database schema, state store, authentication flow, player logic, or business logic was changed.

## 4. Adaptation details

### Application shell
- Adjusted desktop sidebar proportions and spacing.
- Refined navigation item height, spacing, active state, and hover behavior.
- Applied a sticky, translucent top header with backdrop blur.
- Standardized content width and horizontal page padding.
- Refined footer spacing and border treatment.

### Home and content hierarchy
- Reworked the existing hero into a contained editorial surface using the current mascot artwork and current copy.
- Improved hero typography, copy width, action spacing, and responsive artwork placement.
- Refined section heading hierarchy, section rhythm, and view-all actions.

### Cards and media
- Refined podcast, episode, playlist, and creator card surfaces.
- Standardized rounded corners, card padding, image backgrounds, and hover elevation.
- Added restrained image zoom on hover.
- Refined featured and compact card variants without changing their markup or behavior.
- Improved action-button sizing and spacing.

### Forms and workspaces
- Standardized control corner radii and focus feedback.
- Refined empty states, dialog surfaces, and category chips.
- Applied consistent surface treatment to existing studio, listener, community, profile, and admin panels where their existing selectors are present.

### Responsive and accessibility behavior
- Preserved the existing mobile bottom navigation rather than hiding the sidebar container.
- Added explicit mobile navigation label restoration after compact-desktop rules.
- Tuned mobile hero, content padding, headings, cards, and studio statistics.
- Added reduced-motion overrides.
- Kept the existing focus-visible behavior and supplemented form focus feedback.

## 5. Verification

### Completed
- Confirmed the original theme declarations in `globals.css` were not modified; only the new stylesheet import was added.
- Parsed the changed CSS files with `tinycss2`: no stylesheet parse errors.
- Checked opening/closing brace balance in the changed CSS files: balanced.
- Reviewed the responsive cascade, including the mobile bottom-navigation container.
- Ran `node scripts/verify-foundation.mjs`: **13/13 checks passed**.

### Not run
The full Next.js build, lint, typecheck, and test suites were not run in this environment. The uploaded project archive does not contain installed `node_modules`, and `pnpm` is not installed in the execution environment. A browser-based visual regression pass was also unavailable.

## 6. Recommended local verification

From the repository root, install dependencies using the repository's pinned package manager, then run:

```bash
pnpm install --frozen-lockfile
pnpm --filter @castaminofen/web lint
pnpm --filter @castaminofen/web typecheck
pnpm --filter @castaminofen/web test
pnpm --filter @castaminofen/web build
```

After the build, visually check at minimum:
- Desktop widths around 1440px and 1024px.
- Tablet width around 800px.
- Mobile widths around 390px and 360px.
- Persian RTL and English LTR.
- Light and dark themes, if both are enabled in the running deployment.
- Home, Explore, Search, Library, Community, Messages, Studio, Dashboard, and Admin routes.
- Global player overlap with mobile navigation and page content.

## 7. Rollback

To revert this adaptation, remove the `@import "./design-reference.css";` line from `apps/web/src/app/globals.css` and delete `apps/web/src/app/design-reference.css`. No application logic or persisted data is affected.
