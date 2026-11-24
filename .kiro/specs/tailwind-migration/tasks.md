# Tailwind migration (owner decision 2026-11-23)

The owner asked for the stack the steering already named: React, Tailwind 4,
Geist tokens, modular. Before this work `web/` held about 6,260 lines of
hand-written CSS (`styles/app.css` 3,605 lines plus ten `styles/ios/*.css`
files) and used Tailwind utilities in five places.

## Requirements

1. Two styles, one markup: **Web** (≥961px, flat Geist) and **PWA** (≤960px,
   iOS glass). Both look exactly as before; `scripts/visual-baseline.mjs`
   proves it (64+ screenshots, Web 1280px and PWA 390px, light and dark).
2. Styles live in `<Name>.styles.ts` (`cva`, literal Tailwind classes) next to
   each component. Hand-written CSS only in `web/src/styles/theme/` and
   `web/src/styles/pwa/`.
3. Tokens come from `packages/design-tokens` through `@theme`; the default
   Tailwind palette is off.
4. Motion uses `motion`; toasts use `sonner`. No `vaul` (unmaintained).
5. `pwa:` is a width variant (≤960px), not `display-mode: standalone`.
6. `select-none` only on tab bar and navigation-bar controls.
7. Intentional visual changes, done last: no page scrollbar on phones, and no
   visual break between the status bar and the navigation bar.
8. Out of scope: the extension, an IndexedDB offline queue, a POST share target.

## Tasks

- [x] 1. Steering, visual baseline script, selector inventory
- [x] 2. Foundation: `theme/*.css`, `pwa/*.css`, `cn.ts`, motion presets, deps, audit
- [x] 3. Shared UI components to `*.styles.ts`
- [x] 4. Motion audit, then `motion`
- [x] 5. Toasts on `sonner`
- [x] 6. Shell and navigation
- [x] 7. Overview, Login, Not found
- [x] 8. Library
- [x] 9. History, Tabs, Devices, Settings, More, Search, Share target
- [x] 10. Remove `app.css` and `styles/ios/`
- [x] 11. Service worker through `vite-plugin-pwa` (`injectManifest`)
- [x] 12. Phone fixes: scrollbar and top edge (the one allowed `--update` of the visual baseline: pwa shots changed on purpose, web shots stayed identical; 74/74 pixels and styles after)

## Selector inventory (task 1)

Styling classes used outside CSS, each replaced when its component moves:

| Where | Selector | Replacement |
|---|---|---|
| `scripts/e2e-folders.mjs` | `.as-folder-manager__name` | `[data-folder-name]` (done) |
| `components/app/GlassFilterDefs.tsx` | `.as-tabbar__capsule`, `.as-tabbar__search`, `.as-navbar__side:not(:empty)`, `.as-select-toolbar`, `.as-tabbar__item[aria-current]` | `data-glass` attributes, `data-tab-item` (done, task 6) |
| `components/ui/FilterBar.tsx` | `.as-filter-chip` | `[data-chip]` (done, task 3) |
| `components/app/Sidebar.tsx` | `.as-nav__link[aria-current]` | `[data-nav-link][aria-current]` (done, task 6) |
| `components/app/AmbientBackdrop.tsx` | comment on `.as-ambient__layer` | updated with the utility (done, task 6) |
| `styles/pwa/view-transition.css`, `styles/ios/library.css` | `.as-navbar`, `.as-tabbar` | `[data-navbar]`, `[data-tabbar]` (done, task 6) |

Vitest suites that read CSS files: `styles/glassFallback.test.ts`,
`styles/glassContrast.test.ts`, `lib/motion.test.ts` (the snappy spring curve in
`theme/animation.css`, since task 4). They moved with tasks 2 and 10 (`glassFallback.test.ts` reads `pwa/*.css`; `glassContrast.test.ts` reads `tokens.json` only).

## Running the visual check

```bash
# a throwaway server with the seeded vault (never the real one)
ASTRALSYNC_ADDR=127.0.0.1:8097 ASTRALSYNC_DB_PATH=/tmp/as-visual/visual.db \
ASTRALSYNC_WEB_DIST=$PWD/web/dist ASTRALSYNC_TAB_TTL_SECONDS=31536000 \
ASTRALSYNC_OWNER_EMAIL=… ASTRALSYNC_OWNER_PASSWORD=… ./astralsync &

node scripts/visual-baseline.mjs --update   # once, before a change
node scripts/visual-baseline.mjs            # after; writes diffs on failure
```
