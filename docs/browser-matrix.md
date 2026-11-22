# Browser matrix

Tested on 2026-11-22 with the built PWA and the Chrome MV3 extension.

| Target | Build | Automated check | Result | Notes |
|---|---|---|---|---|
| Chromium (Playwright 1.65, Linux arm64) | `web/dist` | Login, overview counts, bookmark table, share save, duplicate, settings, devices pairing, dark theme, accessible names, mobile overflow | **Pass** | 21 checks, 9 screenshots. See `docs/screenshots/`. |
| Chromium + Chrome MV3 extension (Playwright persistent context) | `extension/.output/chrome-mv3` | Pairing UI, key storage, managed folder pull, local push, opt-in tabs/history, popup save, device revocation | **Pass** | 17 checks. Real MV3 service worker, no mocked browser APIs. |
| Chrome MV3 extension | `wxt build -b chrome` | `tsc --noEmit`, config tests, load manifest | **Build pass** | Full pairing/sync exercised as above. |
| Firefox MV2 extension | `wxt build -b firefox` | `tsc --noEmit` | **Build pass** | Browser APIs are feature-detected; manual load remains. |
| Android Chrome PWA | `manifest.webmanifest` | Manifest contract, share route in mobile viewport | **Contract pass** | Physical-device share-sheet test remains manual. |
| Safari macOS | PWA + bookmarklet | Settings renders a real `javascript:` href; share route | **Contract pass** | No Safari extension. |
| iOS Safari | PWA + Shortcut | Template and guide render | **Contract pass** | No iOS extension. |

## Playwright evidence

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

## Not covered

- Firefox desktop manual load and event capture.
- Firefox Android (documented as PWA-only; no extension claim).
- Safari/iOS physical devices.
- A production TLS reverse proxy.

## Mobile shell, menus and gestures (2026-11-22)

Run with Playwright 1.49.0 and bundled Chromium against a fresh container holding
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
disclosed in SUBMISSION.md under third-party assets.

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
