# Browser matrix

Tested on 2026-11-22 with the built PWA and the Chrome MV3 extension, and on
2026-11-23 for two-way bookmark sync, folders and Recently deleted.

| Target | Build | Automated check | Result | Notes |
|---|---|---|---|---|
| Chromium (Playwright, Linux) | `web/dist` | Login, overview counts, bookmark table, share save, duplicate, settings, devices pairing, dark theme, accessible names, mobile overflow | **Pass** | 21 checks, 9 screenshots. See `docs/screenshots/`. 2026-11-22; the script was a local one-off and is not in the repository. |
| Chromium + Chrome MV3 extension (Playwright persistent context) | `extension/.output/chrome-mv3` | Pairing UI, key storage, managed folder pull, local push (snapshot-era sync), opt-in tabs/history, popup save, device revocation | **Pass** | 17 checks. Real MV3 service worker, no mocked browser APIs. 2026-11-22, before two-way sync; local one-off script, not in the repository. Pairing, tabs, history, save-this-tab and revocation were not re-run as a script after the sync rewrite. |
| Two Chromium profiles + Chrome MV3 extension (Playwright persistent contexts) | `extension/.output/chrome-mv3`, fresh server | `scripts/e2e-extension-sync.mjs`: two-way sync of nested folders, moves, order, renames, deletions, restore, edit beats delete, failsafe with Apply once / Cancel, sync folder picker, notify-only, preview, receive only, push once, ignored items, sync log, backoff, outside-folder isolation | **Pass** | 61 checks, real MV3 service workers, real `chrome.bookmarks`. 2026-11-23. |
| Chromium (Playwright) | `web/dist` | `scripts/e2e-folders.mjs` (folder manager, 390px) and `scripts/e2e-deleted.mjs` (Recently deleted, restore) | **Pass** | 15 + 8 checks. 2026-11-23. |
| Chromium (Playwright, touch, 390px and 1280px) | `web/dist` | `scripts/e2e-gestures.mjs`: sheet springs up, small drag snaps back, long drag and fast flick close it, swipe left asks before deleting (cancelled), tab bar and filter pills slide, press scales to 0.96, reduced motion opens the sheet with no transform | **Pass** | 16 checks. Read-only. 2026-11-23, after the `motion` migration. |
| Chromium + Chrome MV3 extension (Playwright persistent context) | `extension/.output/chrome-mv3`, fresh server | `scripts/e2e-extension-capture.mjs`: result toast (Saved, Already saved, Failed with a reason, close button, auto-dismiss, one at a time), fallback to the popup and toolbar tooltip, folder cache, right-click menu built from a vault with 160+ folders (no errors reported by the browser), save into nested folders from a page and from a link, picker window (search, arrow keys, new folder rules), popup quick save with tags and notes, already-saved chip and Update, omnibox suggestions (escaping, five at most) and Enter, save all tabs from the popup and from the menu window, Promote history and open tabs, Sync tab controls | **Pass** | 86 checks, real MV3 service worker. 2026-11-24. The keyboard shortcut, the native right-click menu and the address bar cannot be driven from a script: the script calls the same background functions through the messages `run-command`, `menu-click`, `omnibox-suggest` and `omnibox-enter`. What the browser does with the manifest entries (`commands`, `omnibox`, `contextMenus`) was only checked by loading without errors. |
| Same, popup restyle | `extension/.output/chrome-mv3` | `scripts/e2e-extension-sync.mjs` re-run after the popup moved to tabs | **Pass** | 61 checks, 2026-11-24. |
| Edge | `wxt build -b edge` (`.output/edge-mv3`) | `tsc --noEmit`, manifest check | **Build pass** | Same Chromium build as Chrome. **Not run in Edge.** |
| Firefox quick capture | `wxt build -b firefox` | manifest check | **Build pass, not run** | Uses `browser.contextMenus` (alias of `menus`; `&` in folder names is doubled), plain-text omnibox suggestions, MV2 `browserAction`. The `scripting` permission in an MV2 manifest and `action.openPopup` were not loaded in Firefox. |
| Chrome MV3 extension | `wxt build -b chrome` | `tsc --noEmit`, config tests, load manifest | **Build pass** | Full pairing/sync exercised as above. |
| Firefox MV2 extension | `wxt build -b firefox` | `tsc --noEmit` | **Build pass** | Browser APIs are feature-detected. Bookmark sync was **not** run in Firefox (none on the test host); load it manually and follow the checklist below. Firefox Sync for bookmarks at the same time is discouraged: it can change bookmark IDs. |
| Android Chrome PWA | `manifest.webmanifest` | Manifest contract, share route in mobile viewport | **Contract pass** | Physical-device share-sheet test remains manual. |
| Safari macOS | PWA + bookmarklet | Settings renders a real `javascript:` href; share route | **Contract pass** | No Safari extension. |
| iOS Safari | PWA + Shortcut | Template and guide render | **Contract pass** | No iOS extension. |

## Playwright evidence

Only the scripts kept in `scripts/` (`e2e-extension-sync.mjs`,
`e2e-folders.mjs`, `e2e-deleted.mjs`, `e2e-gestures.mjs`) can be re-run; each prints one line per
check. Every other run in this file, including the web smoke run below and the
mobile, desktop and glass checks further down, used local one-off scripts that
were not committed. Their results are recorded here but cannot be reproduced
from the repository.

The web smoke script exercised 21 checks:

1. login redirect and overview title;
2. manifest link;
3. seeded bookmark count (8);
4. recent-row title/host stacking;
5. eight bookmark rows;
6. share target saves `https://example.com/from-android?utm=share`;
7. the bookmark is persisted in Inbox;
8. a duplicate share reports “Already in your vault”;
9. the duplicate does not increase the total;
10. bookmarklet href starts with `javascript:`;
11. bookmarklet contains `/share-target?url=`;
12. iOS Shortcut guide is present;
13. iOS template contains the share route;
14. settings instructions flow as normal text (not one word per line);
15. devices page lists the two seeded browsers;
16. the pairing dialog issues a six-digit code;
17. dark theme resolves to `rgb(0, 0, 0)`;
18. every button/link has an accessible name;
19. mobile share target has zero horizontal overflow;
20. mobile overview has zero horizontal overflow;
21. no unexpected browser console errors.

The extension script exercised 17 checks in a persistent Chromium profile with
the real MV3 service worker:

1. service worker loaded;
2. web session issues a pairing code;
3. Options UI pairs the browser;
4. `st_…` key is stored in `storage.local`;
5. tabs and history default off;
6. managed `AstralSync` folder appears under Other Bookmarks;
7. eight seeded bookmarks are pulled into it;
8. a local bookmark is created inside the folder;
9. the background answers `sync-now`;
10. the local bookmark is pushed to server Inbox;
11. enabling tabs/history returns counts;
12. a tab snapshot from the extension reaches `/api/tabs`;
13. a history batch from the extension reaches `/api/history`;
14. the popup reports the save result;
15. the popup saves the active tab;
16. the device can be revoked;
17. the next sync rejects the revoked key.

This also uncovered and fixed a real auth precedence bug: an extension request
that carried the dashboard cookie was treated as a web session and failed CSRF.
Bearer keys now take precedence over cookies, and an invalid bearer does not
fall back to a valid cookie. `TestPairingProducesBearerAccess` covers both
cases.

Screenshots:

- `docs/screenshots/overview.png`
- `docs/screenshots/bookmarks.png`
- `docs/screenshots/share-target.png`
- `docs/screenshots/share-duplicate.png`
- `docs/screenshots/settings.png`
- `docs/screenshots/devices.png`
- `docs/screenshots/overview-dark.png`
- `docs/screenshots/share-mobile.png`
- `docs/screenshots/overview-mobile.png`
- `docs/screenshots/extension-options.png`
- `docs/screenshots/extension-popup.png`

## Manual extension checklist

The pairing, pull, push, tab, history, popup-save, and revocation paths are
automated above. The remaining manual checks are:

1. Load `.output/chrome-mv3` in a normal Chrome profile.
2. Confirm `Other bookmarks → AstralSync` appears and personal folders are
   unchanged.
3. Open a private window; confirm no private tabs/history are sent.
4. Disable History in Options; browse; confirm no new history rows.
5. Load the Firefox build and repeat pairing/sync once.

Quick capture, manual (Chrome, Edge, Firefox):

6. Press Alt+Shift+S on a normal page: the toast says **Saved**, then **Already saved**.
   Press it on `about:debugging` or a browser page: the words appear in the popup or the
   toolbar tooltip.
7. Right-click a link and a page: the **Save to AstralSync** tree matches the vault's
   folders; saving into a nested folder shows it in the dashboard. In Firefox check that
   a folder with `&` in its name reads correctly.
8. Type `as zebra` in the address bar: suggestions appear (Firefox shows plain text);
   Enter opens a bookmark, and Enter on words opens the dashboard search.
9. In Options, change the shortcut in the browser's extension shortcut page and confirm
   the new key works.

## Not covered

- Firefox desktop manual load and event capture.
- Firefox Android (documented as PWA-only; no extension claim).
- Safari/iOS physical devices.
- A production TLS reverse proxy.

## Mobile shell, menus and gestures (2026-11-22)

Run with Playwright and Chromium against a fresh container holding
only the seed data. The phone runs emulate a 390x844 screen at 2x with touch and
an iPhone Safari user agent, and gestures are sent as real touch input through the
Chrome DevTools protocol, so they go through the browser's own gesture handling.
This is emulation. It is not WebKit and not a physical device: safe-area insets
evaluate to 0, and the install prompt and standalone window were not exercised.

**Phone, 54 checks**

- No horizontal overflow on login, overview, library, settings, history, tabs,
  devices and search at 390px.
- Form fields are 16px. Tab bar items are at least 78x55px. The "⋯" button is 36px
  but its tap area reaches about 44px in every direction.
- A row has no loose edit, copy or delete buttons. The "⋯" opens a bottom sheet
  with Open, Copy link, Edit, Refresh and Delete; Delete opens a confirmation and
  Cancel keeps the bookmark.
- Bulk select is off until the toolbar Select button is tapped (then it becomes Done). It works in table, list, card and grid, with Select all and a confirmation. Not browser-tested in this change (build, typecheck and unit tests only).
- Swipe: a short swipe snaps back with no action; a long swipe left opens the
  delete confirmation and deletes nothing; a long swipe right opens Edit; swipes
  that begin at the screen edge are ignored; a vertical drag scrolls and never
  moves a row; a swipe does not follow the link under the finger.
- Pull to refresh: a short pull does nothing; a long pull arms the indicator and
  releasing refetches the list exactly once without reloading the page; nothing
  happens when the page is scrolled down or while a sheet is open.
- Drawer, offline banner, and "Can't reach your server" instead of the sign-in
  page when launched offline.

**Desktop, 33 checks (1280px, mouse and keyboard)**

- Each row has exactly one action button; the menu lists the five actions in
  order, takes focus, moves with the arrow keys, Home and End, closes on Escape,
  outside click and Tab, and returns focus to its button.
- The menu on the last row stays inside the window, follows its button while the
  page scrolls, and survives the page re-rendering underneath it.
- Delete and bulk delete ask first; Cancel and Escape delete nothing.
- Focus returns to the row's button after the Edit dialog closes.
- In list, card and grid the button appears on hover and opens from the keyboard.
- The library table no longer scrolls sideways at 1280px.

Still manual: the share sheet on a physical Android device, Add to Home Screen on
iOS, safe-area insets on a notched phone, the Chrome install prompt, and a real
finger on a real touch screen.

The manifest screenshots show seed bookmarks with cover images fetched from the
linked sites (MDN, WXT, Vite, Geist). Those images belong to their owners and are
disclosed in the README under Third-party disclosures.

## Mobile redesign (iOS grammar), 2026-11-22

Checked by command only: `bun run typecheck`, `bun run test` (65 tests),
`bun run build`, `bun run audit:tokens`, `go test ./...`. Layout and gestures
have not yet been looked at in a browser by the integrator; the independent
audit pass uses Chromium device emulation (iPhone 14 profile, 375px, light and
dark, and 1280px for desktop). Chromium emulation is not a real iPhone: safe-area
insets, `navigator.vibrate` (unsupported on iOS Safari), the standalone PWA
status bar and real touch swipes remain manual.

## Mobile iOS glass (2026-11-22)

Automated only: typecheck, unit tests, token audit and build. Not yet verified
on a real device or in Playwright: glass blur, view-transition push/pop,
scroll-driven large titles, sheet springs and haptics. These remain manual.

## Light-mode glass and refraction (2026-11-23)

Checked in headless Chromium at 390x844 (`agent-browser`, no touch emulation):
Overview in light and dark. Cards, grouped lists, tab bar and the plus button
are translucent over the backdrop in both themes, `scrollWidth` 375 vs 390
`innerWidth` (no horizontal overflow), and `html.as-refract` is set with
`--material-glass-filter` resolving to `url(#as-refract) blur(30px) saturate(180%)`.
Screenshots: `docs/screenshots/mobile-light-home-after.png`,
`mobile-dark-home-after.png`.

Not verified: a real iPhone or Android device, WebKit (refraction is expected to
be off there and fall back to the plain blur), the other screens in a browser,
and refraction cost on mid-range Android.

Update 00:25: the noise filter was replaced by a per-element lens map. Headless
Chromium 390px, light: three capsules carry `url(#as-lens-N) blur(2px)` and a 60%
white fill. With the lens on versus off, about 15% of pixels in the tab-bar strip
change; text under the rim is visibly compressed and bent
(`docs/screenshots/mobile-lens-compare.png`, top off, bottom on). Still not checked
on a real Android device or for frame rate while scrolling.

Update 00:40: tab bar at 30% fill; selection is a second lens in the capsule map.
Headless Chromium 390px, Home scrolled: the selection lens changes 6158 px in the
pill area and the capsule lens about 20k px in the bar strip; icons stay visible.
Light, dark and lens-off strips: `docs/screenshots/mobile-lens-compare.png`.

## Desktop full width and collapsible sidebar (2026-11-23)

Headless Chromium 1600x900, Bookmarks: open, sidebar 248px and page 1337px from
x=248; after the toggle, page 1585px from x=0, sidebar hidden and `inert`, label
"Show sidebar", `aria-expanded=false`; state survives reload; Ctrl+B reopens it.
No horizontal overflow. At 390px the toggle is absent and the tab bar remains.
Screenshots: `docs/screenshots/desktop-sidebar-open.png`, `-collapsed.png`.
Not checked: Safari, Firefox, screen readers.

## Desktop search and filter chips (2026-11-23)

Headless Chromium 1440x900: one search field on every page; placeholder
follows the page. Typing "git" on Bookmarks sets `?q=git` and leaves 1 card;
the Inbox chip adds `?folder=`. History: device chips (All 8, Chrome on macOS 5,
Firefox on Linux 3); Chrome + "Last 7 days" shows 5. Tabs: device chips and
Active only sets `?active=1` (all 4 seeded tabs are active, so the count stays
4; mixed data is covered by unit tests). Enter on Overview opens `/search?q=`.
Sidebar dividers are solid; no Search link. No horizontal overflow. At 390px
the top bar is hidden, one search field is visible, History shows 8 rows and
Tabs 4. Screenshots: `docs/screenshots/desktop-*-chips.png`,
`desktop-filterbar-fade.png`. Not checked: Safari, Firefox, screen readers.

## Desktop density and dropdowns (2026-11-23)

Headless Chromium 1440x900 measured: chips, dropdown, layout toggle, Select,
row menu, Promote 28px/13px; top-bar search and Add bookmark 32px; sign-in and
Add bookmark dialog fields 36px. Sort menu opens with focus on the checked item;
ArrowDown + Enter picks "Oldest". 390px: navigation-bar buttons stay 42px, no
overflow. Screenshots: `docs/screenshots/before-density-*.png`,
`after-density-*.png`.

## Desktop typography (2026-11-23)

Headless Chromium 1440x900 on Overview, Bookmarks, History, Settings: every
text node renders a bundled weight (Sans 300/400/500, Mono 300); no synthesised
weights. A mouse click on a sidebar link does not match `:focus-visible`.
390px still renders Sans 400/500/600 (iOS styles). Screenshots:
`docs/screenshots/after-type-*.png`.

## Desktop motion and finish (2026-11-23)

Headless Chromium 1440px. Pills line up with the active chip, layout button and
nav link (0px offset) after clicks and a resize; mid-slide at 120ms the chip pill
is 13px short of its target. Layout morph and select mode captured by pausing
the view-transition animations at 120-150ms: rows, cards, titles and checkboxes
move without ghost copies (`docs/screenshots/motion-*.png`). "/" focuses search,
Escape clears then blurs. Sticky header sits at the top bar edge (56px) after
scrolling. Row menu 0.45 → 1 on hover. Folder dots: Inbox blue, others gray.
Grid hover: cover scale 1.02, stronger border, no shadow. No page errors.
`--force-prefers-reduced-motion`: pill transition ~0s, shimmer off, morph
animations 0-150ms (opacity only). 390px: desktop pills and keycap hidden,
no morph on Select, tab bar pill unchanged, no overflow.
Not checked: Safari and Firefox (no View Transitions in Firefox → instant).
Follow-up: chip pill frozen at 150ms is a whole pill over the neighbouring chip
(`motion-chip-pill-mid.png`). Slider 4→5→6 in 80ms: 2 morphs, slider shows 6 at
once, grid ends at 6. Column morph 6→3 frozen at 140ms shows tiles moving
(`motion-grid-columns-mid.png`).

## Cover corners during the layout morph (2026-11-24)

Bug: while a layout morph ran, the cover's top corners turned square and became
round again afterwards. A named cover leaves its card, so the card's
`rounded-md overflow-hidden` no longer clipped it. Fix: `CoverLink` carries
`data-vt-class="bm-cover"` and `theme/view-transition.css` clips
`::view-transition-group(.bm-cover)` with the card's inner radius.

`scripts/e2e-morph-corners.mjs`, Chromium 1440px, 14 checks, light and dark: the
view-transition animations paused at 120ms (grid column slider 6→5, Cards → Grid),
the cover group computes `overflow: clip` and non-zero top radii; names are cleared
after the morph; reduced motion ends cleanly with no page errors. Screenshots:
`docs/screenshots/morph-corners-*-mid.png`. Not checked: Safari, Firefox (no View
Transitions in Firefox → instant). Cover-less List and Table have no cover group.

## Interaction patterns (2026-11-23)

Headless Chromium 1440px: Ctrl+K opens the palette with focus in the combobox,
groups Go to / Actions / Bookmarks; "git" leaves GitHub; "history" + Enter goes
to /history and closes. Sort popover opens with `as-pop-in` and origin at the
button, Escape plays `as-pop-out` then unmounts. Promote goes pending → success.
Overview stats end on the right digits. Switch has `role="switch"`, toggles
`?active=1`, thumb moves 14px. Copy button morphs and keeps its width (clipboard
stubbed: headless denies clipboard). Tags: new chip "entering", duplicate bumps,
Backspace "leaving" then removed. No page errors. Reduced motion: palette and
popover fade only, switch thumb ~0s. 390px: no palette, no layout change.
Side effect of this run: one seeded history visit ("Go by Example: Slices") was
promoted to Inbox in the dev database.

## Service worker via vite-plugin-pwa (2026-11-23)

Chromium headless, `scripts/e2e-offline.mjs` against the built `web/dist`
(10 checks): registration with scope `/`, control after activation, `/sw.js`
served as JavaScript with `Cache-Control: no-cache`, manifest still has
`share_target` GET `/share-target`, `/api/auth/me` fails offline, offline
navigation still renders, no `/api/` or `/v1/` entries and no per-route pages
in any cache, `offline.html` precached. Routing rules are unit tested
(`src/sw/route.test.ts`). Installability and the share sheet on a real Android
phone remain manual.

## Phone scrollbar and top edge (2026-11-23)

Owner request: no visible scrollbar on phones, and no visual break between the
status bar and the navigation bar. Checked headless with
`scripts/pwa-top-check.mjs` (Chromium, 390x844, DPR 3, touch, light and dark,
`/`, `/bookmarks`, `/history`, `/settings`, scroll 0 and 400):

- `<html>` computes `scrollbar-width: none` and `scrollbar-gutter: auto` at
  390px; no scrollbar takes width (`innerWidth - clientWidth` is 0) and there is
  no horizontal overflow. Desktop keeps `scrollbar-gutter: stable`
  (visual baseline, web shots: 36/36 identical pixels and computed styles).
- At scroll 0 the navigation bar is transparent. Scrolled, a blur and tint layer
  fades in (opacity from `scrollEdgeOpacity`) and dissolves over 44px through a
  mask, so the old hard edge is a soft fade. Light overview, 8px luminance change
  in the page gutter: 19.3 before, 14.7 after; the screenshots show the step is
  gone. Dark changed little in the headless run (4.4 to 4.1).
- Pull to refresh still works with `overscroll-behavior: none`
  (`e2e-gestures.mjs` 16/16); offline check 10/10.
- Not verifiable headless: `display-mode: standalone` and
  `env(safe-area-inset-top)` cannot be emulated in Playwright (the inset is 0),
  so the strip under the status bar and the notch are checked by reading the code
  (the layer is `top: 0` inside a sticky bar that pads by the inset). The
  `theme-color` colour and how Android/iOS draw the status bar need a **manual
  check on a real phone**, installed, light and dark.

## Two-way bookmark sync checklist (manual, per browser)

Run on a fresh profile with a test vault.

1. Pair, then Sync now: the sync folder shows Bookmarks bar, Other bookmarks,
   Inbox and Mobile bookmarks with the vault's bookmarks.
2. Create a folder with two bookmarks inside Other bookmarks; Sync now; the
   dashboard shows them nested.
3. Drag a bookmark to another folder and reorder two; Sync now; check the
   dashboard and a second browser.
4. Delete one bookmark; Sync now; it is gone from the dashboard and listed under
   Recently deleted; restore it and Sync now.
5. Delete seven bookmarks at once; the popup shows **Needs review**; Cancel keeps
   them in the vault; Sync now and Apply once removes them.
6. Options → Sync folder → pick another folder; confirm; it fills with the vault
   and the old folder stays untouched.
7. A bookmark outside the sync folder never appears in the dashboard.
