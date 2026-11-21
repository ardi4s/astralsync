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
