# Fluid glass PWA (mobile ≤960px)

Checkpoint before this work: commit `355cb53`. Revert: `git checkout 355cb53 -- web/ packages/`.

Owner decisions (2026-11-22):
1. Applies to every viewport ≤960px (`MOBILE_SHELL_QUERY`), installed or not.
   Desktop ≥961px stays exactly as it is (Geist).
2. Behind the glass: a blurred backdrop built from the covers of recent bookmarks
   (Apple Music style).
3. Real `backdrop-filter` on every glass component, cards and rows included.
   Keep it behind ONE switch so it can be downgraded to "fake glass"
   (tint + edge, no backdrop-filter) on cards/rows if scrolling stutters on Android.
4. Mobile colors follow Apple iOS system colors, light and dark.
   Tint/accent = iOS systemBlue. Font stays Geist Sans (only colors change).

Skills: `~/.agents/skills/ios-design` (SKILL.md, reference/anti-slop-craft.md
motion laws, reference/mobile-controls.md),
`~/.config/opencode/skills/apple-motion/SKILL.md`,
`~/.config/opencode/skills/ui-ux-pro-max/references/pro-rules.md`.

## Ground rules (every agent)

- Desktop must not change. Every new rule lives inside
  `@media (max-width: 960px)` (or is a no-op without the mobile classes).
- No raw colors in app CSS/TSX. New colors go into
  `packages/design-tokens/tokens.json` (light and dark keys in parity, 8-digit
  hex for alpha), then `cd packages/design-tokens && bun run build`, then use the
  generated variables. `bun run audit:tokens` must pass.
- Contrast: text on glass ≥4.5:1 over the real backdrop. Use a scrim layer in
  the backdrop so this holds for any cover.
- `prefers-reduced-transparency: reduce` → solid surfaces.
  `@supports not (backdrop-filter)` → solid surfaces.
  `prefers-reduced-motion: reduce` → no transforms/springs, opacity only.
- Motion (ios-design anti-slop-craft): tabs never slide (crossfade ≤150ms);
  press feedback on press-in 100–150ms; finger-driven = spring; everything
  else <300ms strong ease-out; only `transform`/`opacity` animate.
- bun is at `~/.bun/bin`. Run `cd web && bun run typecheck && bun run test`
  before reporting. Do NOT run docker or git.
- Edit only files you own. Cross-file needs go in your final report.

## Stage 1a — Visual system (agent "glass-system")

Owns: `packages/design-tokens/tokens.json` + generated files +
`packages/design-tokens/src/materials.css`, new
`web/src/styles/ios/theme.css`, `web/src/styles/ios/glass.css`,
`web/src/styles/ios/components.css`, `web/src/styles/ios/shell.css`,
new `web/src/components/app/AmbientBackdrop.tsx`, `web/src/main.tsx`
(CSS imports only).

- [ ] V1 iOS palette in tokens.json (prefix `ios-`): systemBackground,
  secondary/tertiarySystemBackground, label, secondary/tertiary/quaternaryLabel,
  separator, opaqueSeparator, systemFill…quaternarySystemFill, systemBlue,
  systemRed, systemGreen, systemOrange, systemYellow, systemGray(1–6),
  light and dark values from Apple HIG.
- [ ] V2 `theme.css`: under ≤960px remap the semantic `--color-*` variables
  (bg, bg-subtle, surface, text, text-secondary, text-muted, border,
  border-subtle, primary, on-primary, link, focus, success, danger, warning,
  hover, info…) to the iOS tokens for both themes (respect `data-theme` and
  `prefers-color-scheme` exactly like semantic.css does). Primary actions and
  nav-bar text buttons use systemBlue.
- [ ] V3 Glass material tokens in materials.css: regular / thick / thin / chrome
  fills per theme, edge highlight (inner top light line), shadow, and
  `--glass-blur-card` / `--glass-blur-chrome`. The single downgrade switch:
  a class `html.as-glass-lite` that sets card/row blur to none.
- [ ] V4 `AmbientBackdrop.tsx`: fixed full-screen layer behind the app on
  mobile. Loads the covers of up to 4 most recent bookmarks that have a cover
  (existing `getBookmarks` from `lib/api` via TanStack Query; reuse the
  `["bookmarks", …]` key style). Cheap rendering: draw covers into a small
  canvas (≈32×64 px) once, show it scaled up with a light CSS blur, saturation
  boost and a theme scrim on top. Crossfade when the set changes. No covers →
  soft neutral iOS backdrop. `aria-hidden`, `pointer-events: none`. Renders
  nothing on desktop. Export `AmbientBackdrop` (named). The motion agent mounts
  it in `AppShellLayout`.
- [ ] V5 Glass for primitives (glass.css/components.css): tab bar capsule
  (already), nav-bar capsules, page search field (iOS search field: pill,
  glass fill, magnifier, clear button style), segmented control, InsetList
  section (glass group), sheet/dialog panel and ActionMenu popover/sheet
  (thick glass), toasts, select toolbar, buttons (`.as-button` primary =
  systemBlue filled pill; secondary = glass pill), badges/chips (glass pills).

## Stage 1b — Motion (agent "motion", parallel with 1a)

Owns: `web/src/components/app/*.tsx` (incl. AppShellLayout, BottomNav,
PageHeader), `web/src/components/ui/*.tsx`, `web/src/components/dashboard/*.tsx`,
new `web/src/lib/motion.ts` (+test), new `web/src/lib/navTransition.ts` (+test),
new `web/src/styles/ios/motion.css` (import it last from `main.tsx`; coordinate:
only add that one import line).

- [ ] M1 `motion.css` tokens: spring easings via CSS `linear()` (snappy,
  smooth, bouncy) + fallbacks, durations. Press interaction classes:
  `.as-press` (scale 0.96 on :active, spring back on release), row variant
  (highlight, no scale), bar-button variant (opacity). Apply to cards, tiles,
  list rows, inset rows, chips, buttons, nav-bar buttons, tab items, FAB-like
  controls by adding classes in the components you own and by selector in
  motion.css for page-level markup (`.as-card`, `.as-tile`, `.as-bm-list__item`,
  `.as-folder-link`, `.as-button` …) inside ≤960px.
- [ ] M2 Tab bar: the selected pill is ONE element that slides between tabs
  with a spring (measure positions; transform only). Tab content switch =
  crossfade ≤150ms, no slide.
- [ ] M3 Push/pop transitions for drill-down: More→Search/Devices/Settings,
  Settings→/settings/:section, Home "See All". Use the View Transitions API
  (`document.startViewTransition`) with `flushSync` around navigation where
  supported; direction via `document.documentElement.dataset.navDir =
  "forward" | "back"`; Back (UI and browser/Android back via popstate) = back.
  New page slides in from the right, old page shifts left 30% and dims; back
  reverses. Tab switches never use this. Fallback without the API: instant.
  The nav bar and tab bar stay put (`view-transition-name`).
- [ ] M4 Large title → small title: title scales/fades smoothly while scrolling
  (scroll-driven, transform/opacity only, no layout animation).
- [ ] M5 Sheets: spring entrance from bottom, spring-back on cancelled drag,
  velocity-aware dismiss (keep existing sheetDrag logic); backdrop fade.
  ActionMenu popover (desktop) untouched; on phone it is a sheet already.
- [ ] M6 Lists: new rows appear with a short fade+rise (≤220ms) only on first
  mount of a page, never on every re-render, and not on recycled data.
  Swipe rows: spring snap-back, action reveal follows the finger.
- [ ] M7 Mount `<AmbientBackdrop />` (from `./AmbientBackdrop`, created by the
  glass-system agent) as the first child inside the mobile shell. If the file
  does not exist yet when you typecheck, report it; do not create it.
- [ ] M8 Haptics: `haptic("light")` on tab change and on sheet snap.

## Stage 2 — Glass pages (agent "glass-pages", after 1a)

Owns: `web/src/styles/ios/{library,ephemeral,home,settings}.css` and, only for
adding class names, the page TSX files under `web/src/pages/`.

- [ ] P1 Library: list rows inside a glass group; cards/tiles = glass cards with
  cover, edge highlight, radius `--radius-lg`; folder chips = glass pills,
  selected = systemBlue fill; select checkboxes = iOS round checkmarks
  (systemBlue). "⋯" stays plain.
- [ ] P2 History/Tabs: glass grouped lists, device section headers in iOS
  footnote style, swipe Promote reveal in systemGreen.
- [ ] P3 Home: stat tiles as glass cards (2×2), grouped lists glass.
- [ ] P4 Search, More, Settings (+ subpages), Devices: glass groups, iOS
  segmented control, destructive rows systemRed.
- [ ] P5 Login and share-target screens on mobile: glass card over the backdrop.

## Stage 3 — Integrate (agent "integrate", after 1b and 2)

- [ ] Apply cross-file requests. typecheck, test, `bun run build`,
  `bun run audit:tokens`, `cd server && go test ./...`.
- [ ] Update `.kiro/steering/geist.md` (mobile uses the iOS glass system: iOS
  colors, glass on all mobile surfaces, cover backdrop; desktop remains Geist),
  `.kiro/specs/astral-sync/design.md` + `tasks.md`, README "Phone app feel",
  `docs/browser-matrix.md`.
- [ ] Redeploy DEV ONLY: `docker compose -f docker-compose.dev.yml up -d --build`
  (never the default compose file). `/healthz` on :8090 must be 200.

## Stage 4 — Audit (independent agent, loops to Stage 3 on NEEDS_CHANGES)
