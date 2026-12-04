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
| Chromium (Playwright, 390px touch and 1280px) | `web/dist`, fresh server | `scripts/e2e-import-export.mjs`: Settings Import and Export on both layouts, a refused text file, preview (detected format, counts, skipped reason, sample), nothing written by the preview, import with tags and note, undo to Recently deleted, a file with nothing new cannot be imported, the Library opens on the imported folder, HTML, CSV and JSON downloads (name and type), no horizontal overflow, no console errors | **Pass** | 41 checks. 2026-11-28. A full-page screenshot resizes the viewport and flips the layout, which remounts the page; the script takes viewport shots only. |
| Chromium + Chrome MV3 extension (Playwright persistent context) | `extension/.output/chrome-mv3`, fresh server | `scripts/e2e-extension-import.mjs`: Options import disabled until paired, refused text file (no file name in the message), preview, import, tags, no source browser, undo, the popup's Sync tab link | **Pass** | 15 checks, real MV3 extension. 2026-11-28. Import parsers were tested against hand-written fixtures; no real export from Chrome, Firefox, Floccus or Linkding was available (see `server/internal/transfer/testdata/README.md`). Not run in Firefox or Edge. |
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
7. the bookmark is persisted in Stash;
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
10. the local bookmark is pushed to server Stash;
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

Screenshots (kept locally, not in the repository; re-captured 2026-12-04 from the demo build with the new logo: desktop 1440px light and
dark, phone 390px at 2x, the extension popup and Options in Chromium 1228):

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
the Stash chip adds `?folder=`. History: device chips (All 8, Chrome on macOS 5,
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
scrolling. Row menu 0.45 → 1 on hover. Folder dots: Stash blue, others gray.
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
promoted to Stash in the dev database.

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
   Stash and Mobile bookmarks with the vault's bookmarks.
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

## Phone redesign (2026-11-24)

Reference: `docs/mockups/phone-screens-full.html`. Checked in Chromium (Playwright,
390x844 at 2x with touch, light and dark) against a local server with the
built `web/dist`.

- Screens rendered and read: Home (Vault), Library (folder list), a folder,
  All bookmarks, Detail, History, Open tabs, More, Share target (saved,
  already saved, no link), Recently deleted, the add sheet, the row menu, the
  delete alert and the selection toolbar. No horizontal overflow on any of them.
- Pages are pure white (`rgb(255, 255, 255)`) and pure black (`rgb(0, 0, 0)`).
- `scripts/e2e-*.mjs`, run on the built app: folders 15/15, deleted 8/8, gestures
  16/16, offline 10/10, settings sections 18/18, grid columns 25/25, morph
  corners 14/14. `e2e-gestures.mjs` and `e2e-grid-columns.mjs` now open the
  phone list at `/bookmarks?all=1`, because the phone Library opens on the
  folder list.
- Visual baseline: Web 1280px, light and dark, 36/36 identical to the baseline
  recorded before the redesign, in pixels and in computed styles (desktop did
  not change). The baseline was then re-recorded with the new phone screens
  (Library root, a folder, Detail added): 80 screenshots, 80/80 on a second
  run. Both runs used the Chromium build that recorded the baseline; the
  `headless_shell` build shifts text widths by under 1px and fails every shot.
- Unit tests: web 365/365, extension 225/225, Go cached pass, `bun run
  audit:tokens` passes.

Not verified:

- A real iPhone, Safari or WebKit. `corner-shape: squircle` and the lens
  refraction on the chrome are Chromium features; elsewhere they fall back to
  ordinary rounded corners and plain blur.
- The white symbol on the blue folder is weak in light mode (accepted by the
  owner). White text on the blue fill is about 4.0:1 in light and 3.7:1 in dark,
  so labels on it stay 16px or larger at weight 600 or more.
- Android Chrome installed, and the status-bar colour (see the notes above).
- The Library has no tag filter chips: the API has no tag filter.
- History and Open tabs rows on a phone no longer have a "⋯" menu (Open and
  Copy link); a tap opens the link and Promote is the round button or a swipe.

## Phone search (2026-11-24)

Pages on the phone have no search field; the Search button beside the tab bar is
the only way in. Checked in Chromium at 390px, light and dark, on the built app:
no visible search field on Library, History or Tabs; tapping the Search button
opens `/search` with the page's field focused; typing `go` and Enter shows
Bookmarks, History and Open tabs; the History and Tabs chips narrow the results
(`/search?q=go&in=tabs`); See All opens Library "Results" with a back button to Search.

Not verified: that the keyboard really rises on an iPhone or Android phone. The
button focuses a hidden field inside the tap and the page's field then takes the
focus (the usual way to keep the iOS keyboard up); Playwright can confirm the
focus, not the keyboard. The phone visual baseline in `scripts/.visual` is out of
date for Library, History, Tabs, More and Search and needs recording again.

## One glass for the top capsules, tab bar and Search button (2026-11-24)

Computed style read in Chromium at 390px on the built app, light and dark, at rest and
scrolled: the navigation-bar capsules, the tab bar capsule and the round Search button
have the same background, the same backdrop filter (lens, blur, saturate), the same 1px border and the same shadows, and all four deepen their
shadow together once the page scrolls (`data-scrolled`). Before this, the top capsules used
a denser fill (0.65 / 0.5) and a different shadow. Sizes differ (44px against 62px).
Not verified on an iPhone: how the lens and blur compare with iOS system chrome there.

Made clearer the same day (owner: "super bening"): the glass fill is 0.10 white (light) and
0.14 (dark), down from 0.30 and 0.35, and the blur is 4px with saturate(1.8), up from 2px, so
content passing under the bars softens instead of competing with the tab labels. Read back
in Chromium: `rgba(255, 255, 255, 0.1)` / `rgba(28, 28, 30, 0.14)` and `blur(4px) saturate(1.8)`
on all four elements.

Refraction against blur, checked with black and white stripes behind the bars (a worst
case, `/tmp` script, not in the repository): at 2px the stripes bend visibly at the rim
of the tab bar and the Search circle but stay readable across the middle; at 9px the lens
still ran but the blur after it smoothed the bend away and the stripes became grey haze,
so 9px was dropped; 4px keeps the bend at the rim and softens the middle. The lens runs
before the blur in the filter (`url(#lens) blur() saturate()`), so more blur always costs
refraction. The lens is Chromium only. On a white page clear glass looks white;
the lens, the rim and the shadow are what show it. Not compared with a real iPhone.

Why the bars still looked frosted on a phone (owner screenshot, Android Chrome, 2026-11-24):
two things sat between the glass and the content. (1) Where the lens is not drawn, the bars
fell back to `glass-chrome`: 0.75 white with blur(30px). They now use `glass-floating`, the
same clear fill and 4px blur with or without the lens. (2) The scroll-edge strip behind the
top capsules was dense glass with blur(30px), and the fade behind the tab bar went to solid
page colour, so the lens only bent a smear. Both are now a soft fade of the page colour (75%
to 0% at the top, 70% to 0% at the bottom) with no blur. Checked in Chromium, light and dark,
mid-scroll: a cover and the green Promote button show through the "+" button and the Search
circle and bend at the rim. Side effect: the small "Vault" title at the top can now overlap
content passing under it. Not verified: why the lens was not drawn on that phone (the code
needs a Chromium brand and `CSS.supports("backdrop-filter", "url(#…)")`); the fallback is
now clear too, so it should look the same either way.

## Liquid glass for the bars, after the owner's reference (2026-11-24)

The navigation-bar capsules, the tab bar, its compact form and the Search button now use the
physical lens of the liquidglass.archisvaze.com export the owner sent: Snell's-law refraction
(IOR 3) over a squircle rim, a saturated rim and a specular highlight, no blur, a 10% tint and
a 20px inner glow (`web/src/lib/liquidGlass.ts`, `GlassFilterDefs`, `refraction.css`). The
selection toolbar and menus keep the gentler lens because they hold text.

- Checked against the export: at 280x80 with a 40px radius the port gives a displacement scale
  of 173.535, the same as the export (IOR 3, 39px rim, slab 60px = 0.75 of the height). Unit test.
- Tint: 10%, not the export's 5%. `glassContrast.test.ts` (label on clear glass over the worst
  case backdrop, 4.5:1) fails below about 10%; the test was not loosened.
- Scale ratio: 0.5 of the physical shift. At 1.0, on 44 to 62px tall bars, text under the rim
  broke into ink-like slivers and the Search button showed blobs; 0.5 bends letters like glass
  and keeps the middle clear. Read from Chromium screenshots at 4x, light and dark, on the Home
  list scrolled under the bars.
- Known roughness: a small dash can show near the top of the Search circle where the shift flips
  sign; tab labels sit over crisp content now that there is no blur, so a line of text can run
  behind "Home".
- Chromium only. Elsewhere the bars use `glass-floating`: the same 10% tint with a 4px blur
  and no bend. Not compared with an iPhone.

Blur added after the owner asked for "a little" (2026-11-24): a 1px Gaussian blur inside the
filter, before the displacement (as the demo does), so the middle softens and the bend at the
rim stays readable (`GLASS_BLUR` in `liquidGlass.ts`). Tried 0, 1, 2 and 3.5 on the Library list
under the tab bar, Chromium, light, 3x: 0 left jagged slivers of text; 1 keeps mirrored letters
at the rim but smooth; 2 turned the bend into streaks; 3.5 looked frosted and lost the bend.
The "no blur" lines above describe the version before this one.

## Squircle corners on iPhone (2026-11-24)

On an iPhone the cards had plainly rounder corners than on Android: WebKit has no
`corner-shape: squircle`, so it drew the circular radius. Now `corner-squircle` falls back to a
`-webkit-mask-box-image` of a squircle-cornered square (superellipse, exponent 4) scaled to the
radius token, with the circular `border-radius` zeroed so the mask is the shape (a mask can only
remove pixels, and the squircle covers more than a circular corner).

- Checked in Chromium by applying the shipped fallback rule (read from the built stylesheet) to
  boxes of 156x108, 342x140, 300x300 (radius 32) and 342x214 (radius 40) and comparing with
  `corner-shape: squircle` at 3x: 41 to 112 pixels differ (anti-aliasing at the edge), against
  5,600 to 8,700 for the plain circular radius.
- Not verified in WebKit itself: no WebKit can run on the build machine (missing system libraries,
  no sudo). Whether iOS Safari draws `-webkit-mask-box-image` with an SVG data URL this way is
  expected, not tested. Look at the Library cards on the phone.
- Shapes with an outer shadow (sheets, alerts, menus, toasts) use `corner-squircle-native` and
  stay circular in WebKit, since a mask would clip the shadow. A test fails if the mask is put on
  a shape that has a `shadow-*` class.

## Top scroll edge: solid at the top (2026-11-24)

Owner screenshot from Android showed text scrolled under the status bar cut raw at the top edge,
and the lighter fade (75% at the top) let 25% of the text run into the clock on iOS. The scroll
edge layer (`PageHeader.styles.ts`) is now the page colour at 100% at the top edge, 55% at 45% of
its height and clear at the bottom, with a solid `::before` exactly `env(safe-area-inset-top)`
high. Checked in Chromium at 390px, light and dark, Library scrolled 420px: the top line fades out
instead of being cut, the gradient reads `rgb(255,255,255) 0%, 0.55 at 45%, transparent 100%`
(dark: black). Android Chrome gives an inset of 0, so only the gradient shows there.

Not verified: the solid inset zone on an iPhone (Playwright always reports an inset of 0, the
`::before` measured 0px), and how it looks on the Android phone. The Android status bar cannot be
made transparent in a stable installed PWA: only `theme-color`, set to the page colour by
`syncStatusBarColor()`. Not done yet: the inline script that sets `theme-color` before first paint,
and an 8px (instead of 4px) gap above the navigation capsules.

Revised the same day (owner: a faint seam was still visible at the cut): the scroll edge now goes
100% at the top, 75% at `env(safe-area-inset-top)` (the cut under the status bar), 50% 28px below
that, then clear at the bottom of the layer; the navigation capsules sit 8px below the inset
(was 4px). Read back in Chromium at 390px (inset 0): `100% at 0px, 0.75 at 0px, 0.5 at 28px,
transparent at 100%`, layer 84px high, capsule top at 8px, light and dark. On an inset of 0
(Android) the layer simply starts at 75%. The iPhone case was only imitated by overriding the
gradient with a 47px inset: no seam at the cut, nothing readable under the first 47px. Not
checked on a real iPhone or on the Android phone.

Correction to the paragraph above (owner: the seam got worse): with an inset of 0 (Android) the 100%
and 75% stops met at 0px, so the layer began at 75% and a quarter of a cropped line showed at the
edge. The 75% stop is now at `max(env(safe-area-inset-top), 12px)` and the 50% stop 28px after it.
Read back in Chromium at 390px, light and dark: `100% at 0px, 75% at 12px, 50% at 40px, clear at
84px`; contrast of the page text in the top 6px is 9/255 (light) and 0/255 (dark), so no line is
cropped visible at the edge. On an iPhone the 75% stop sits at the inset. Not checked on a phone.

Smoother again (owner screenshot, Android, grid layout: the cover images still showed a line at the
cut): the scroll edge is now an S-curve (smoothstep, 9 stops) instead of three linear pieces: 100%
from the top to `max(env(safe-area-inset-top), 6px)`, then 96, 84, 68, 50, 32, 16, 4, 0% over the rest
of the layer, so the fade starts and ends flat. Read back in Chromium at 390px, light and dark; the
Library grid scrolled 330px shows no cover edge at the top, the covers appear gradually. Not checked
on the phone. The screenshot was taken at 2:32 WIB, about four minutes after the previous build,
so it may still have been the build with the 75% start: an installed PWA keeps running its old
bundle until it is closed and opened again.

Capsules lower on Android (owner): navbar top padding is `max(env(safe-area-inset-top) + 8px, 16px)`
(was inset + 8px, before that inset + 4px). On Android (inset 0) the capsules sit 16px from the top;
on an iPhone they stay 8px under the status bar. Read back in Chromium at 390px: capsule top 16px,
bottom 60px, bar 64px high, large title at 68px (each page moves 8px down). Not checked on a phone.

## Bookmark cards on the phone: one soft card with elevation (2026-11-24)

The Library's Card and Grid layouts and the Home Stash now draw each bookmark as one card (owner: "bagi dua":
cover on top, title and host below). Fill `bg-card`: `#f7f7f8` light, `#121214` dark (was `#f2f2f2`/`#1c1c1e` in the
mockup). Elevation is iOS-like: a three-layer soft shadow in light, a lighter fill plus a 1px top light in dark
(a shadow barely shows on black). No border. Two layers: the frame (squircle by `corner-shape`, plus the shadow) and
a surface inside it (fill, clip, the squircle as a mask for WebKit), because a mask clips an outer shadow.
Read back in Chromium at 390px, light and dark: frame radius 32px, squircle, surface `rgb(247,247,248)` /
`rgb(18,18,20)`, `overflow: hidden`, cover radius 0 (the surface rounds its top corners); the shadow is not clipped
in the Home rail (it carries padding for it). Mockup: `docs/mockups/card-layouts.html`.

Not verified: WebKit (the mask path); a long host still truncates in the two-column Grid ("lab.thethinker.de…").
The visual baseline for the phone is out of date again.

### Cover placeholder for bookmarks without an image (2026-11-25, Chromium 1228, 390px)

Owner's vault copy (38 bookmarks, 11 without a cover: 9 unreachable from the server, such as
`127.0.0.1`, `10.27.3.228` and hosts without DNS, and 3 reachable pages with no image), served
by a local build on port 8099:

- Grid (2 columns): every tile 191px tall (before: 80px and 191px mixed, and a cover-less tile
  next to a cover stretched to 191px with ~110px empty). Card: every card 308px (before: 168px
  and 308px).
- Names fit the width with 10px padding once Geist 800 has loaded ("Sharepoint" 30.7px,
  "Google" 46.6px, both 157px wide in a 177px tile); addresses in Geist Mono 700 stop at 22px.
  The first build measured before the font arrived and under the 0.01ms reduced-motion
  transition and overflowed the tile; fixed by loading the computed font and `transition-none`.
- The missing-favicon square in the host row is a small globe on the phone.
- Light and dark checked by screenshot.

Visual baseline: the stored baseline (2026-11-24) no longer matches the working tree for reasons
older than this change (16/80). A fresh baseline recorded from the working tree without this change
(port 8096, freshly seeded vault) and compared with this change (port 8097, same database copy):
80/80 pixels and 80/80 computed styles. The seeded vault's bookmarks all get a cover or an icon card,
so the placeholder does not appear in the baseline; it is covered by the 390px run above and by
Vitest. Not verified: WebKit, a real phone.

### Tags when saving, and on Home (2026-11-25, Chromium 1228, 390px)

Copy of the owner's vault, local build on port 8099 (`/tmp/shots/tags.mjs`):

- Add bookmark: "Design" + Enter, then "to read, tools" typed and saved gives `design`,
  `to-read`, `tools`. Saving an address that already exists adds the tags; the toast says
  "That bookmark already exists. Tags added."
- Home: the Tags section sits between Stash and Folders, chips in count order
  (`#design 3`, then the count-1 tags by name), the row scrolls sideways, no page overflow.
- A chip opens `#design` with "3 bookmarks tagged design" and a back button to Vault; the
  API returns the same 3 for `?tag=design`.
- Not verified: WebKit, a real phone, the desktop clear-tag button in a browser.

### Tag colours, More symbols, tags on share and in the extension (2026-11-25)

Chromium 1228, copy of the owner's vault, local build on port 8099 (`/tmp/shots/colors.mjs`):

- Home Tags at 390px, dark and light: each chip has its tag's hue (`#design` teal, `#docs` blue,
  `#event` amber, `#extension` green; 5 hues over 10 tags), fill 200 / ink 900 from Geist.
- Desktop 1280px `?tag=design`: the table's tags are coloured the same (`design` teal, `geist` amber).
- More at 390px: no folder icons (0), three plain symbols.
- Share target and the extension's tag fields are covered by Vitest (`ShareTargetPage.test.tsx`,
  `saved.test.ts`, `saveTabs.test.ts`) and the extension builds; they were not run in a browser.

### Motion system (2026-11-29)

Chromium 1228 (headless, aarch64), throwaway vault with 696 history rows and 40 bookmarks, local
build on port 8091; the build before the change on port 8092 with a copy of the same vault
(`scripts/e2e-motion.mjs`, 24 checks, `MOTION_BASELINE_URL` set):

- Web 1280px: the page animates on a route change and keeps no inline transform; first rows
  stagger with a bounded number of animations; filtering fades the leaving rows out as inert
  copies, glides the rest, and a row stays clickable meanwhile; a hovered card lifts with a
  shadow; a dialog fades in with focus inside; the theme cross-fades and changes; headings below
  the fold reveal when scrolled to.
- Reduced motion: no `motion` entrances and no theme cross-fade.
- Phone 390px: rows keep their staggered entrance, no horizontal overflow.
- Scrolling History at 4x CPU: 1280px 19 frames, 59 ms style per frame, against 18 frames and
  61 ms for the build before the change; 390px 132 frames against 136, 1.7 ms against 1.5 ms of
  style. Both builds recalculated the style of the 504-row desktop table on every scroll frame
  (about 57 ms at 4x). Cause, found with a trace (`StyleRecalcInvalidationTracking`, reason
  `Animation`): `StatusButton` (the Keep button in every desktop row) always renders its spinner
  face, at opacity 0 while idle, and its `animate-spin` ran forever, about 500 infinite CSS
  animations. The spinner now spins only while pending (`StatusButton.test.tsx`). After the fix:
  0 running animations at rest, style recalc 0.1 ms per frame (3 elements instead of 500),
  1280px scrolling at 1x 179 frames in 3 s (median 16.7 ms, was 33 ms) and at 4x 134–143 frames
  (was 19). The motion script now checks style time per frame (≤ 4 ms) and at most 10% of frames
  over 50 ms; the slow frames left come from software paint in headless Chromium without a GPU.
- The existing e2e scripts still pass (gestures, deleted, folders, browser-chips,
  history-retention, settings-sections, grid-columns, offline). `e2e-morph-corners` fails its
  reduced-motion check ("morph ends and clears", 500 ms wait) on this machine on both builds.
- Not verified: WebKit, a real phone, screen recordings, the visual baseline (recorded on the
  owner's vault; it now runs with reduced motion unless `VISUAL_MOTION=play`).
- Deployed to `astralsync-dev` (port 8090, the owner's vault, 688 history rows) at commit 86d7cb7:
  healthy, same bundle as the local build, `e2e-motion` 26/26 (1280px 142 frames at 4x CPU,
  0.0 ms style a frame). The filter check now searches the second row's title, so it works on any
  vault (it searched a word only the throwaway vault had).

### Sliding selection and reveal on filter and tab change (2026-11-29)

Chromium 1228 (headless, aarch64), throwaway vault with two paired browsers, port 8091:

- `scripts/e2e-motion.mjs` 33/33. New checks: at 390px the browser chips' yellow pill passes
  through in-between positions and ends under the chosen chip, the rows reveal one by one, no
  leaving copies are made, and the chosen chip is transparent; a tab bar switch reveals the new
  page's rows; the phone theme choice slides; the web theme is one segmented control.
- Extension Options in real Chromium with the MV3 build (local script): Sync direction is a
  radiogroup of three, the pill slides and ends under the choice, the choice is saved, arrow keys
  move it, the popup tabs keep their pill (8/8). `e2e-extension-sync` 61/61 on a fresh vault (it
  uses the new radio). On the seeded vault its failsafe step fails because 7 of 53 bookmarks is
  under 20%, which is about the vault's size, not this change. `e2e-extension-import` 15/15.
- The other e2e scripts pass; `e2e-morph-corners` keeps its pre-existing 13/14.
- A chip press on History at 390px takes about 390 to 470 ms to paint the new selection, both
  before and after this change (it re-renders about 500 rows); the reveal adds no measurement.
- Deployed to `astralsync-dev` at commit bd4f62b (bundle `index-DEh5isTa.js`, the same on
  the deployed demo): `e2e-motion` 33/33 against the live URL, chip checks included.
  Backup taken with the container stopped; `integrity_check` ok, 84 bookmarks.

### Phone navigation bar: higher bar title, longer scroll edge (2026-11-29)

Chromium 1228 at 390px (Android-like, safe-area inset 0), Home scrolled 600px, measured against the
live build before the change:

- Bar 64px to 56px tall; the small title's middle from 38px to 30px from the top (8px higher); the
  capsules move up with it.
- Scroll edge: it holds the page colour to the middle of the bar, then fades over 56px below the bar
  instead of 28px (82px of fall instead of about 51px). Screenshots show content fading under the
  title with no hard line.
- Web 589/589, `e2e-motion` 33/33, `e2e-gestures` 16/16, `e2e-browser-chips` 17/17,
  `e2e-settings-sections` 18/18, `e2e-folders` 15/15 (fresh vault). Not checked on an iPhone: there
  the bar starts 8px under the status bar, as before.

### Phone: words under row titles in Geist Sans (2026-11-29)

Chromium 1228 at 390px, every visible text node in Geist Mono listed per page: More had its three
subtitles in mono, the Library folder list had the Stash line. Both now use `note` (Geist Sans,
`phone-meta`, secondary). Left in mono on purpose: counts ("23 items", chip counts) and the
bookmarklet link, which is shown as code. Devices, Settings and its subpages had no mono text.

### More: destination names at the section size; mono only for hosts and small details (2026-11-29)

- More at 390px: Devices, Recently deleted and Settings are named at the size and weight of
  "Appearance" (`phone-section`, 22/26 at 700); their subtitles stay Geist Sans. The version in the
  footnote ("v0.1.0") is Geist Mono.
- Recently deleted: the host in each row is now Geist Mono (`sqlite.org`, `vercel.com`); the rest
  of the line stays Geist Sans.
- Mono scan of Home, Library, History, Tabs, Devices, More, Settings and Recently deleted: what
  remains in mono besides hosts and the version is counts (stat numbers, the Stash badge, chip
  counts, "56 items", group counts) and the `#` of tags, left for the owner to decide.
- Web 591/591, typecheck, build.

### Sign-in page (2026-11-29)

Chromium 1228, throwaway vault, 1280px and 390px, light and dark:

- Layout: brand in the top corner, one column (no card) with "Sign in to your vault" and the host
  being signed in to in Geist Mono, Email and Password, Sign in, "You stay signed in on this browser
  for 7 days.", and the version at the bottom. The phone uses its own title role and capsules.
- Behaviour (local script, 7/7): the email has focus on load; Enter with nothing typed asks for the
  email; Enter signs in and goes to `next`; after 5 wrong passwords the server's wait time is shown
  ("Too many failed sign-in attempts. Try again in N min.") without marking the email; no overflow
  at 390px; no page errors. Vitest `LoginPage.test.tsx`: field-specific messages, the password is
  focused and selected after a wrong one, show/hide password, Caps Lock warning, safe `next`.
- `getByLabel("Password")` in the e2e scripts is now exact, because the Show password button also
  contains the word. `e2e-motion`, `e2e-gestures`, `e2e-browser-chips`, `e2e-settings-sections`,
  `e2e-history-retention`, `e2e-offline` and `e2e-grid-columns` pass with the new page.
- Restyled the same day in the shadcn login pattern with Geist (owner request): a muted page (the
  hover tint over the page colour), the brand on an inverted tile above one bordered card with a
  soft shadow, title and description, square-cornered fields with placeholders, a full-width black
  button (also on the phone, where primary is otherwise a blue capsule), and the host and version
  under the card. Light and dark at 1280px and 390px checked by screenshot; the local flow script
  7/7 again; `e2e-motion` 33/33, `e2e-settings-sections` 18/18, `e2e-gestures` 16/16,
  `e2e-browser-chips` 17/17, `e2e-history-retention` 24/24, `e2e-grid-columns` 25/25,
  `e2e-offline` 10/10. Running the lockout check locks sign-in from that address for 15 minutes, so
  it runs last.
- Follow-up the same day (owner report: the capsules' glass showed only white): the scroll edge now
  holds the page colour to 8px into the capsules (inset + 16px) and ends 28px below the bar, about
  68px of fall on Android. At 390px on Stash the lower half of the capsules shows the rows under them
  again, and the small title stays on page colour. The bar keeps its 8px-higher position.

- iOS 26+ draws its own Liquid Glass scroll-edge blur about 38-40pt under the status bar of an installed
  web app (black-translucent + viewport-fit=cover); CSS cannot turn it off. In the installed iPhone app only
  (`@supports (-webkit-touch-callout: none)` + `display-mode: standalone`) the bar moves down 30px
  (`--as-ios-edge-clear`, owner choice). Chromium: the variable stays 0px and the bar is unchanged (capsule
  top 12px). Not verifiable here: the effect is system chrome, so the iPhone check is the acceptance test.
  `e2e-motion` 33/33 (one flaky run of the phone stagger check, 32/33, passed on rerun).
- Follow-up: the scroll edge no longer adds the 30px to its hold, so on the iPhone content shows up to
  the status bar again (under the system blur) while the bar stays below the blur. Emulated in Chromium
  (inset 59px, the variable forced to 30px): capsules at 101-145px, page colour held to 79px, rows visible
  above the capsules, title readable.
- The iPhone offset is now 20px (owner choice; 30px first).
- Search tap on the phone: the keyboard bridge input moved out of the tab bar. The bar hides itself while a
  field has focus, which hid the bridge and dropped focus to BODY before the Search field took it (focus trail
  on the old build: A, INPUT, BODY, search-page-input); iOS closes the keyboard at that BODY. New build: A,
  INPUT, search-page-input, no BODY. Chromium 390px with touch; the iPhone keyboard itself is checked on device.
- Owner choice: in the installed iPhone app the bar is back at its place (offset 0) and the scroll edge holds
  no page colour (`--as-edge-hold: 0px`), so content scrolls up under the status bar and only the system blur
  covers it. All gradient stops now use `--as-edge-hold` (the inner stops still had the older inset + 16px).
  Emulated (inset 59px): rows visible from the top, capsules at 71-115px. Android unchanged (capsule top 12px).
- iPhone bar offset 10px (owner choice), hold stays 0.
- iPhone bar offset 20px (owner choice), hold stays 0.
- Bookmark Detail (phone): the Delete button showed an empty red circle. A large button has 24px side
  padding on the phone, so a 50px button left 0px for the icon (measured: icon 0x20). Button now has an
  `icon` variant (square, no side padding) and never shrinks an svg. Measured after: icon 20x20, centred, light
  and dark. Scan of 14 pages at 390px (839 icons in buttons and links) and 1280px (2616): none squeezed.
- Overview (2026-12-03): the web page now has the phone Home's sections in the same order (stat row, Stash,
  Tags, Folders, From other browsers) through the same components, with `web:` styles, plus a web-only
  Browsers list (`pwa:hidden`). The phone's title is "Overview" (was "Vault"); its layout is unchanged.
  Checked in Chromium on a throwaway vault (seeded demo, port 18080) at 1440px, 1100px and 390px: no
  horizontal overflow (scrollWidth 1425/1440, 1085/1100, 390/390), the title reads "Overview" at all three.
  Not done: the visual baseline was not re-recorded (Home changed on both layouts), and the e2e scripts
  were not re-run.
