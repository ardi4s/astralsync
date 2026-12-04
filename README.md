# AstralSync

**A self-hosted vault for the links your browsers refuse to share.**
Bookmarks, history, and open tabs in one private, Geist-built dashboard.

AstralSync is a Kiroween 2026 **Frankenstein** entry: a Go + SQLite server, a
React PWA, and a WXT browser extension stitched into one small system you run
yourself. No cloud account, no telemetry, no page content.

![Overview](docs/screenshots/overview.png)

On a phone (≤960px) the installed app has its own layout:

<p>
  <img src="docs/screenshots/phone-home.png" width="240" alt="Home on a phone: Overview, sync status, stat row, Stash covers and glass folders">
  <img src="docs/screenshots/phone-library.png" width="240" alt="Library on a phone: a folder list with the Stash first">
  <img src="docs/screenshots/phone-detail.png" width="240" alt="Bookmark detail on a phone: cover, title, address, folder and tags, Open, Edit, Delete">
</p>

## What works

- **Curated bookmarks** with folders, tags (added when saving, sharing or editing,
  each tag in its own soft Geist colour), search, and share-to-Stash. Choosing a folder opens an
  indented tree with search under the field, and your existing tags are one-tap chips under the tag field.
- **Android Web Share Target** at `GET /share-target` with URL extraction,
  a review screen (title, folder, tags, then **Save** or **Save and open**; nothing is saved
  until you press one), deduplication and save status.
- **Safari and iOS fallbacks**: a draggable bookmarklet and a copyable iOS
  Shortcut template, both using the same share route.
- **Browser extension pairing** with one-time codes and hashed device keys.
- **Two-way bookmark sync** of nested folders, order, renames, moves and
  deletions, inside one sync folder per browser (by default a dedicated
  `AstralSync` folder; another can be picked after a confirmation). Nothing
  outside that folder is read or touched. Safety: a run that would delete or add
  more than 20% of the items (at least 5) waits for **Apply once** or **Cancel**
  in the popup; an edit made elsewhere beats a deletion; deleted bookmarks stay
  in **Recently deleted** for 90 days. Per browser you choose **Both ways**,
  **Send only** or **Receive only**, can **Push once** / **Pull once**,
  **Preview** the planned changes, or let automatic runs **only tell you** what
  is waiting. The sync design is inspired by Floccus; the implementation is
  written independently and copies no Floccus code.
- **Folder management** in the dashboard: create, rename, move and delete
  nested folders (deleting one moves its contents to Stash).
- **Opt-in tab snapshots** and **opt-in history import**, both read-only in the
  dashboard and excluded from private windows. **How long history is kept** is a choice in Settings
  (1, 7, 30 or 90 days, 30 by default): older visits are deleted automatically, and shortening the
  choice deletes them at once, after asking how many. Bookmarks are never deleted this way.
- **Keep** (the API and spec call it Promote) turns a history item or open tab into a
  bookmark in Stash. A row whose address is already a bookmark shows as **Kept**, from the vault,
  until that bookmark is deleted; only the row you pressed is busy, and a repeat says
  "Already in Stash." History is grouped by day on the web and the phone. The Keep button is a
  quiet grey capsule with a bookmark-plus icon.
- **Status you can trust.** The sync line (top bar, sidebar, Home on the phone) is computed from
  your paired browsers: needs review, changes waiting, synced, or the time of the last sync. The
  Devices page says "skipped on purpose" for items a browser leaves out and where to act on
  "needs review". Reloading or opening a link shows the shape of the app at once, and a render error
  shows a Reload screen instead of a blank page.
- **Library** in table, list, card or grid (2 to 8 columns) with sorting, search,
  tags, notes, bulk select (via a Select button), and one plain "⋯" menu per bookmark. Deleting always asks
  first. Covers and icons are fetched once by your server and served from it, so
  viewing the library never contacts the saved sites.
- **Phone layout** when installed (≤960px), redesigned 2026-11-24:
  - Pure white or pure black pages. Colour appears only in components, as fills:
    Apple blue for actions, yellow for what needs a look (the Stash count), green
    for data moving between browsers and the vault (Synced; the Keep buttons are quiet grey), red only for
    delete.
  - Full-capsule controls, no rules and no cards. Spacing and a soft edge blur
    separate things. Stats are a flat row of numbers.
  - Floating glass chrome: navigation-bar capsules, a tab bar with a separate
    search circle that shrinks to the active tab while you scroll down, sheets,
    menus, alerts, the selection toolbar and toasts.
  - Geist only, with a strong weight and size hierarchy. Folders are glass folder
    icons with a symbol in the middle.
  - Home is Overview, the same page as on the web (sync status, stat row, Stash, tags, folders, "From other
    browsers"). Tags shows every tag as a chip with its count, most used first, wrapped onto as many rows as needed; one opens
    the bookmarks with that tag. Library opens on the folder list. Tapping a bookmark opens a
    Detail screen with Open, Edit and Delete (Delete asks first). History is
    grouped by day and Open tabs by browser, each row with a round Keep
    button (a bookmark-plus icon on a quiet grey capsule). A row shows the site's icon when a bookmark on the same host has one cached by
    your server, otherwise the host's first letter; nothing is fetched for other hosts.
    A bookmark without a cover image (none found, or the site is not reachable from your
    server, such as a LAN address) shows the site's name in heavy Geist on a colourful
    mesh gradient, or its IP address in Geist Mono, so every card is the same size. The
    colour comes from the name, so a site always looks the same; nothing is fetched.
    There is no search field on any page: the round Search button next to
    the tab bar opens Search with the keyboard already up, and chips under the field
    choose what to search (All, Bookmarks, History, Tabs). History, Open tabs, Library
    and Search also have **browser chips** (All browsers, then one per paired browser with
    its count; Library adds a Vault chip for bookmarks no browser saved). A bookmark
    remembers the browser that first saved it (sync, quick save or Keep). More holds Devices,
    Recently deleted, Settings, the theme and Sign out, each with a plain symbol (they are screens, not folders).
  - Bottom sheets (same clear glass as the tab bar) you can drag down to dismiss, swipe a row right to edit (or
    keep, in History and Tabs) or left to delete (with confirmation), and pull
    down to refresh. Every gesture has a button or menu equivalent. Spring
    transitions move only `transform` and `opacity`; reduced motion and reduced
    transparency are honored.
  - Not yet tested on an iPhone or in Safari. The lens refraction on the chrome is a
    Chromium feature and falls back to plain blur elsewhere. Squircle corners are
    `corner-shape: squircle` in Chromium and a mask of the same curve in WebKit; sheets,
    menus and toasts keep ordinary rounded corners in WebKit because a mask would clip
    their shadow.
  - Desktop (≥961px) keeps its flat Geist layout. The phone redesign did not change it; later
    changes (below) apply to both.
- **Import and export** in Settings (web, installed app and the extension's Options):
  - Import reads a bookmarks file on your server and shows what it found before it writes
    anything: the format (detected, or chosen by you), new bookmarks, folders, tags, and what is
    skipped and why (already in your vault, repeated in the file, not an http or https address).
    Everything lands in a new `Imported <date>` folder with the source's folders inside it, tags,
    notes and added dates kept, and one **Undo** that moves it to Recently deleted. Covers are not
    fetched during an import.
  - Formats: bookmarks HTML (Chrome, Edge, Brave, Firefox, Safari, Linkding, Shiori, Pinboard,
    Raindrop, Linkwarden), XBEL (Floccus), Firefox backup JSON, the Chrome/Edge/Brave `Bookmarks`
    file, Linkwarden, Karakeep, Pinboard and Omnivore JSON, Pocket, Raindrop and spreadsheet CSV,
    a plain list of addresses, and AstralSync's own JSON.
  - Export downloads everything or one folder as bookmarks HTML, CSV (Raindrop's columns) or
    AstralSync JSON. History, tabs, covers and deleted bookmarks are not included. Exporting and
    importing again gives back the same folders, order, tags, notes and dates (CSV loses empty
    folders; HTML and CSV turn a comma in a tag into a space, and CSV turns a `/` in a folder name
    into `∕`).
  - The extension only uploads the file to the vault; sync then brings it into the sync folder.
  - Most layouts are written from the app's own documentation and hand-written fixtures, not from
    real exports; see `server/internal/transfer/testdata/README.md`. Chrome's and Firefox's file
    layouts have no public specification.
- **Recently deleted** keeps deleted bookmarks for 90 days with **Restore**, **Delete forever**
  (one bookmark) and **Empty trash**, each of the last two after a confirmation.
- **Motion** on the web and the installed app, from one scale in the design tokens (120, 200, 300
  and 450ms): the page fades in on a route change, rows appear once, lists glide when you filter,
  sort, delete or Keep, cards lift on hover, dialogs and covers fade in, the theme cross-fades, and
  headings below the fold rise in as you scroll. Every single-choice control (sidebar, tab bar,
  chips, layout, theme and history choices, and the extension's tabs and Sync direction) slides its
  highlight to the new choice, and the content then reveals row by row. The web stays restrained
  and the phone keeps its springs. Only `transform` and `opacity` move, nothing waits for an animation, and reduced motion
  makes it all instant.
- **Keyboard** (web): `/` searches the page, `Ctrl/⌘ K` opens the command palette, `Ctrl/⌘ B` toggles
  the sidebar, `?` lists them. Rows of chips that scroll sideways fade the side that hides chips.
- **Device management**, live/offline heartbeats, and revocation.
- **Geist design system** with light, dark, and system themes, semantic tokens,
  keyboard-visible focus, reduced-motion support, and a restrained stitched-seam
  motif as the only Kiroween flourish.
- **Single binary** serving the API and the built PWA, plus Docker Compose.

### Deliberately out of scope for this MVP

- AI tagging or semantic search. The spec keeps them optional; this build keeps
  keyword search and manual tags working without a provider.
- Safari/iOS extensions. Those platforms use the bookmarklet/Shortcut paths.
- Hosted multi-tenant accounts. AstralSync is one operator and one vault.

## Architecture

```text
┌──────────────────────┐        Bearer device key        ┌────────────────────┐
│ WXT extension        │ ──────────────────────────────▶ │ Go API             │
│ Chrome / Firefox     │   change feed, sync ops,        │ chi-free net/http  │
│ bookmarks/tabs/hist. │   tabs, history                 │ sessions + CSRF    │
└──────────────────────┘                                 │ device pairing     │
                                                         │        │           │
┌──────────────────────┐   HttpOnly session + CSRF       │        ▼           │
│ React PWA            │ ──────────────────────────────▶ │ SQLite (WAL)       │
│ dashboard + share    │   /api/*                        │ migrations + seed  │
└──────────────────────┘                                 └────────────────────┘
```

Two data planes are kept separate on purpose:

- **Curated**: folders and bookmarks. Durable, tagged, searchable.
- **Ephemeral**: history events and active tabs. Read-only, time-bounded, never
  allowed to mutate bookmarks directly. The only bridge is **Keep** (called Promote in the API).

The PWA is a client-side route (`/share-target`) that authenticates with the
existing cookie, obtains CSRF from `/api/auth/me`, and calls
`POST /api/bookmarks`. The manifest intentionally uses `GET` because a service
worker/route can read query params without multipart complexity; the URL is
validated again on the server.

## Quick start

Requirements: **Go 1.22+**, **Bun 1.4+**, and optionally Docker.

```bash
git clone https://github.com/your-name/astralsync.git
cd astralsync

cp .env.example .env
# Set ASTRALSYNC_OWNER_EMAIL and ASTRALSYNC_OWNER_PASSWORD

bun install
make build                 # tokens, web, Chrome, Firefox and Edge extension

set -a; source .env; set +a
cd server
go run ./cmd/astralsync
```

Open <http://localhost:8080> and sign in with the email and password from `.env`. The first
run creates `astralsync.db` and seeds a small, deterministic demo vault.

### Development

```bash
# Terminal 1: API on :8080 (serves the built SPA if web/dist exists)
make dev-server

# Terminal 2: Vite with /api proxy on :4321
make dev-web
```

`make dev-server` rebuilds the web bundle first. For a faster loop, run the Go
server once and keep Vite's HMR.

### Docker

```bash
cp .env.example .env
# set ASTRALSYNC_OWNER_EMAIL, ASTRALSYNC_OWNER_PASSWORD and ASTRALSYNC_PUBLIC_URL

docker compose pull        # prebuilt image: ghcr.io/ardi4s/astralsync:latest
docker compose up -d
# or build from this checkout instead: docker compose up -d --build
```

The image is published by `.github/workflows/image.yml` on every push to `main`
(`latest` and the commit SHA, for linux/amd64 and linux/arm64). Without Compose:

```bash
docker run -d --name astralsync -p 8080:8080 --env-file .env \
  -v astralsync-data:/data ghcr.io/ardi4s/astralsync:latest
```

The database lives in the `astralsync-data` volume. The container serves the
PWA and API on port `8080`.

### Public demo

`docker-compose.demo.yml` runs a separate demo vault: its own container
(`astralsync-demo`), volume and credentials (`.env.demo`, git-ignored; see
`.env.demo.example`), on `127.0.0.1:8095` behind a reverse proxy. It sets
`ASTRALSYNC_DEMO_LOGIN=true`, so the sign-in page shows the demo email and
password with a **Use demo account** button, and `ASTRALSYNC_DEMO_RESET_MINUTES=60`
so the page says the vault is reset every hour. Never turn `ASTRALSYNC_DEMO_LOGIN`
on for a vault with your own data: it shows the owner password to anyone.

The reset runs outside the server, from cron on the host: it removes the demo
volume and starts the container again, which seeds the demo data.

```bash
docker compose -p astralsync-demo --env-file .env.demo -f docker-compose.demo.yml up -d --build
# crontab: reset at the top of every hour
0 * * * * cd /path/to/astralsync && docker compose -p astralsync-demo --env-file .env.demo -f docker-compose.demo.yml down -v && docker compose -p astralsync-demo --env-file .env.demo -f docker-compose.demo.yml up -d
```

The hosted web app (`vercel.json`) builds only `web/` and forwards `/api` and
`/v1` through `api/backend.js` to the server in the `BACKEND_URL` environment
variable, set in the Vercel project, not in the repository.

### Logs

The server writes one line per API request to stdout (`docker logs -f <container>`):

```text
level=INFO msg=request method=POST path=/api/sync/tabs status=200 duration_ms=11 bytes=28 auth=device device=01a2… device_name="Dia on Windows" received=14 stored=14 complete=true request_id=req_4871ed8ec5ca0b10
level=WARN msg=request method=GET path=/api/sync/changes status=401 … client=10.0.0.5 error_code=unauthorized auth_error="device key unknown or revoked" request_id=req_…
```

- Level follows the status: 5xx is `ERROR`, 4xx is `WARN`, the rest `INFO`.
- `auth=device|session` and the device id and name say who called. A failed
  request adds `client`, `origin`, `error_code`, `error` and, for a 401, why
  (`device key unknown or revoked`, `session cookie expired or unknown` or `no
  credentials sent`).
- Sync endpoints add counts: `sync/ops` the batch size and the result per status
  (`applied`, `conflict`, …), `sync/changes` the cursor and `returned`, tabs and
  history what was received and kept, `sync/status` the pending counts.
- `request_id` is the same value as `error.requestId` in the response body and
  the `X-Request-ID` header, so an error shown in a browser can be searched in
  the log.
- Logs never contain passwords, keys, cookies, pairing codes, URLs, titles or
  request bodies.
- `ASTRALSYNC_LOG_LEVEL` is `debug`, `info` (default), `warn` or `error`. Web
  files (`/assets`, `/icons`, `/sw.js`) and health checks are logged only at
  `debug`.

```bash
docker logs astralsync-dev 2>&1 | grep -E "level=(WARN|ERROR)"   # problems only
docker logs astralsync-dev 2>&1 | grep req_4871ed8ec5ca0b10        # one request
```

## Android share target

`web/public/manifest.webmanifest` declares:

```json
{
  "action": "/share-target",
  "method": "GET",
  "params": { "title": "title", "text": "text", "url": "url" }
}
```

1. Open AstralSync in Chrome for Android and install it.
2. Sign in once so the session cookie exists in the installed PWA.
3. Share any link and choose **AstralSync**.
4. `/share-target` extracts the first valid `http(s)` URL from `url` or `text`,
   strips trailing prose punctuation and fragments for dedupe, and shows a review
   screen: edit the title, pick a folder (Stash by default), add tags, then press
   **Save** or **Save and open**. **Save** shows the result for a moment and closes the
   window the share opened (where the browser refuses, the result stays on screen);
   **Save and open** opens the bookmark's folder in the Library. **Cancel** saves nothing.
   The dashboard's **Add bookmark** dialog offers the same two buttons.

If the shared text has no URL, the page offers a manual add dialog. If the
session expired, the URL stays in the query string and the page links to login
with a safe `next` path.

## Safari, iOS, and browsers without Share Target

Settings → **One-click bookmarklet**: drag the link to the bookmarks
bar. It opens `/share-target?url=…&title=…` in a short-lived tab.

Settings → **iOS Shortcut fallback**: build a Shortcut with **URL Encode** and
**Open URLs**, using the copied template. The existing PWA session does the
authentication; no separate API token is exposed to iOS.

## Browser extension

```bash
cd extension
bun run build:chrome     # .output/chrome-mv3
bun run build:firefox    # .output/firefox-mv2
bun run build:edge       # .output/edge-mv3 (the Chromium build, for Edge)
```

Load the unpacked build, open **Devices** in the dashboard, generate a one-time
code, then paste it into the extension's Options page.

- **Import** is in Options (the popup's Sync tab links to it): choose a file, check the preview,
  import, undo. It writes to the vault only, never into the browser.
- Bookmark sync works inside one folder: the dedicated **AstralSync** folder
  under Other Bookmarks, or another folder you pick in Options → Sync folder.
  The browser's top-level node cannot be picked. Every write is checked against
  that folder first.
- The first sync with a folder merges it with the vault by address and deletes
  nothing. After that, folders, order, renames, moves and deletions sync both
  ways. The vault's top-level folders (Bookmarks bar, Other bookmarks, Stash,
  Mobile bookmarks and your own) appear inside the sync folder; a bookmark saved
  straight into the sync folder goes to Stash.
- The popup offers Sync now, Preview, Push once and Pull once, and shows a
  review with Apply once / Cancel when a run would delete or add a lot.
- Options → Sync log keeps the last 1000 runs in the browser: counts and error
  kinds only, never titles or addresses. Failed runs retry after 1, 2, 4… minutes,
  up to an hour.
- Bookmark sync was exercised in Chrome. The Firefox build compiles and
  feature-detects its APIs but has not been run against a vault; see
  [`docs/browser-matrix.md`](docs/browser-matrix.md) for the manual checklist.
- Tab snapshots and history are opt-in in Options. Private/incognito windows are
  excluded.
- **Quick capture** (Chrome, Edge, Firefox desktop):
  - Right-click a page or link → **Save to AstralSync** with the vault's nested folder
    tree (up to 150 folders; **More folders…** and **New folder…** open a small window).
  - **Alt+Shift+S** (changeable in the browser) saves the current page to Stash.
  - Every save ends in words, never an icon: **Saved**, **Already saved** or **Failed**
    with one line of why. The words appear as a small toast in the page; on pages an
    extension cannot script they appear in the popup, or in the toolbar tooltip. The
    toolbar badge stays the sync status. The toast writes one element and reads
    nothing from the page, and its text never contains an address or a title.
  - Type `as` plus a space in the address bar to search your bookmarks (five
    suggestions; Enter opens one, or the dashboard search).
  - Tags can be added in the popup, the folder picker and Save all tabs (they go to every
    tab); the vault's most used tags are offered.
  - The popup has three tabs: **Save** (title, folder, tags, notes, and where the page
    is already saved; **Save** closes the popup and the page shows the result,
    **Save and open** also opens the bookmark's folder in the vault; plus **Save all tabs**
    into one new folder), **Recent**
    (history and open tabs with **Keep**) and **Sync**.
  - Extra permissions: `contextMenus` and `scripting`. Safari has no bookmarks or
    omnibox API and needs macOS and Xcode, so it stays on the bookmarklet and Shortcut.
- Device keys are stored in `browser.storage.local`; the server stores only a
  SHA-256 hash. Revoking a device invalidates its key immediately.

## API

All app routes live under `/api` and are also aliased under `/v1` for the
original spec contract. Key endpoints:

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/login` | email + password | Exchange for session + CSRF |
| `GET` | `/api/auth/me` | cookie | Owner and CSRF token |
| `GET` | `/api/auth/demo` | none | The demo account, only when `ASTRALSYNC_DEMO_LOGIN=true`; `404` otherwise |
| `GET` | `/api/overview` | cookie/device | Counts and recent activity |
| `GET`/`POST` | `/api/bookmarks` | cookie+CSRF/device | List/search/sort/filter by `tag`, or create (with tags) |
| `GET` | `/api/tags` | cookie/device | Tags with bookmark counts |
| `GET`/`PATCH`/`DELETE` | `/api/bookmarks/{id}` | cookie+CSRF/device | Read, edit title/notes/folder/tags, delete |
| `POST` | `/api/bookmarks/bulk-delete` | cookie+CSRF/device | Delete up to 200 |
| `POST` | `/api/bookmarks/{id}/fetch-metadata` | cookie+CSRF/device | Refresh cover, icon, description |
| `GET` | `/api/bookmarks/{id}/cover`, `/favicon` | cookie/device | Cached image served by this server |
| `GET` | `/api/folders` | cookie/device | Folder tree with counts |
| `POST` | `/api/folders` | cookie+CSRF/device | Create a folder (nested, depth ≤ 8) |
| `PATCH`/`DELETE` | `/api/folders/{id}` | cookie+CSRF/device | Rename or move; delete (contents go to Stash, or `?cascade=true`) |
| `GET` | `/api/bookmarks/deleted` | cookie/device | Recently deleted (90 days) |
| `POST` | `/api/bookmarks/{id}/restore` | cookie+CSRF/device | Restore a deleted bookmark |
| `DELETE` | `/api/bookmarks/deleted/{id}`, `/api/bookmarks/deleted` | cookie+CSRF | Delete one forever, or empty Recently deleted |
| `GET` | `/api/history` | cookie/device | Read-only timeline: `?limit=` (default 100, at most 2000), `total`, and `bookmarked` per row |
| `GET`/`PATCH` | `/api/settings` | cookie (read: or device) | History retention in days (1 to 365); a change that deletes visits needs `confirm` |
| `POST` | `/api/history/{id}/promote` | cookie+CSRF/device | Keep in Stash |
| `GET` | `/api/tabs` | cookie/device | Read-only open tabs |
| `POST` | `/api/tabs/{id}/promote` | cookie+CSRF/device | Keep in Stash |
| `POST` | `/api/import/preview` | cookie+CSRF/device | The file is the body (`?format=`, `?parentId=`). Detects the format and returns counts; writes nothing |
| `POST` | `/api/import` | cookie+CSRF/device | Apply a preview (`{previewId}`); one transaction |
| `DELETE` | `/api/import/{id}` | cookie+CSRF/device | Undo an import (to Recently deleted) |
| `GET` | `/api/export` | cookie/device | `?format=netscape-html\|csv\|astralsync-json`, `?folderId=` |
| `GET` | `/api/devices` | cookie | Paired devices |
| `POST` | `/api/devices/pairing-code` | cookie+CSRF | One-time code |
| `POST` | `/api/devices/pair` | code | Create device + API key |
| `DELETE` | `/api/devices/{id}` | cookie+CSRF | Revoke |
| `GET` | `/api/sync/snapshot` | cookie/device | Folders/bookmarks + cursor |
| `GET` | `/api/sync/changes?since=` | cookie/device | Change feed with tombstones; `410 cursor_expired` past retention |
| `POST` | `/api/sync/ops` | device | Idempotent batch of folder/bookmark changes with `baseVersion`; deletion guard |
| `POST` | `/api/sync/status` | device | Report sync direction and pending counts for Devices |
| `POST` | `/api/sync/history` | device | Idempotent history batch |
| `POST` | `/api/sync/tabs` | device | Complete tab snapshot |

`GET /healthz` and `GET /readyz` are unauthenticated. Errors use
`{"error":{"code","message","requestId"}}`.

## Security model

- No default credential ships. The server refuses to start without
  `ASTRALSYNC_OWNER_EMAIL` and `ASTRALSYNC_OWNER_PASSWORD`. The password is
  stored as a bcrypt hash; the `.env` file itself holds it in plain text, so
  keep that file private.
- Owner login exchanges email and password for a 7-day HttpOnly, SameSite=Lax
  session cookie. Mutations also require `X-CSRF-Token`.
- Import files are read by your server only: at most `ASTRALSYNC_IMPORT_MAX_MB` (10) and 100,000
  bookmarks, only http(s) addresses, XML entities are never expanded, and the log records the
  format and counts, never an address, title, note or file name. Exported CSV cells that start
  with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet does not run them.
- Failed sign-ins are rate limited: 5 per client address or 20 per email in 15
  minutes, then `429`. Set `ASTRALSYNC_TRUST_PROXY=true` behind a reverse proxy so
  the limit applies per visitor.
- Cover images and favicons are downloaded by the server, checked by their bytes
  (not the remote Content-Type), stored under the media directory, and served
  from this origin only. Opening your library does not contact the saved sites.
- Covers follow Shiori's approach: large landscape images are re-encoded as JPEG
  (max 1600px wide, EXIF dropped); smaller, square or portrait images and, when
  a page has no cover, its largest icon (≥16px, ICO included) become a 1200×800
  card over a heavily blurred, brightened copy of themselves, using Shiori's
  blur, brightness and scale. Images over 50 megapixels are refused
  before decoding.
- The server fetches the pages you save, including private addresses. Only the
  signed-in owner and paired devices can trigger it.
- Device API keys are random 256-bit values, returned once and stored hashed.
- Extension hosts are allowed through CORS; arbitrary web origins are rejected.
- Wrong pairing codes are rate limited too: 5 per client address or 20 in total
  in 15 minutes, then `429`. Other endpoints need a session or device key and
  are not rate limited; use a reverse proxy with limits for a public server.
- SQL uses parameters; the SPA fallback resolves inside `web/dist`.
- Stored: URLs, titles, folder names, tags, notes, timestamps, the page
  description and cached cover and icon images, and tombstones of deleted items
  for 90 days. Page bodies, cookies, and form data are never stored.
- The server can read everything it stores. There is no end-to-end encryption;
  use disk or volume encryption if you need it at rest.
- Private/incognito windows are filtered before tab or history ingestion.

## Tests and checks

```bash
make test
# Go: API, migrations, CSRF, pairing, folders, change feed, sync ops
# Web: URL extraction, share target, folder tree, UI helpers (Vitest)
# Extension: sync engine, failsafe, convergence, root picker, log, quick capture (Vitest)

make typecheck
make build
```

Latest run (2026-12-04, after the Overview change and the new logo): `go vet` and `go test -count=1` (207 top-level
tests), web typecheck, 618/618 tests and build, extension typecheck, 240/240 tests and the Chrome,
Firefox and Edge builds, and `bun run audit:tokens`. The e2e scripts below were not re-run after
this change, and the visual baseline was not re-recorded.

Verified in this repository (2026-11-29, after the motion changes, R21, from a clean build): `go vet`
and `go test` (207 top-level tests), web 588/588, extension 240/240, `bun run audit:tokens`, and the
Chrome, Firefox and Edge builds. Browser checks on a throwaway vault with 696 history rows and two
paired browsers: `e2e-motion` 33/33 (route enter, row stagger, list exit and glide, hover lift, dialog,
theme cross-fade, scroll reveal, reduced motion, the phone's sliding chip and segmented highlights, rows
revealing after a chip press and a tab switch, and the History scroll cost: 0.1ms of style a frame at 4x
CPU, down from about 57ms), `e2e-gestures` 16/16, `e2e-deleted` 12/12, `e2e-folders` 15/15,
`e2e-browser-chips` 17/17, `e2e-history-retention` 24/24, `e2e-settings-sections` 18/18,
`e2e-grid-columns` 25/25, `e2e-offline` 10/10, `e2e-extension-import` 15/15 and `e2e-extension-sync`
61/61 (on an empty vault: its failsafe step needs 7 deletions to be over 20% of the vault).
`e2e-morph-corners` 13/14: its reduced-motion check fails the same way on the build before the change.
`e2e-motion` 33/33 also passed against the deployed demo. The visual baseline was not re-recorded.

Earlier run (2026-11-29, after the dashboard clarity changes): `go vet` and `go test` (207
top-level tests), web 568/568, extension 238/238, `bun run audit:tokens`, and the Chrome, Firefox and Edge
builds. Browser checks on a throwaway vault: `e2e-deleted` 12/12 (including Delete forever and Empty
trash), `e2e-folders` 15/15, `e2e-browser-chips` 17/17, `e2e-gestures` 16/16, `e2e-history-retention`
24/24, `e2e-settings-sections` 18/18, plus screenshots of the boot shell, History by day, the shortcut
list and the phone's Tabs and More at 390px and 1280px.

Earlier run (2026-11-28, after import and export): `go vet` and `go test` (204
top-level tests), web 552/552, extension 238/238, `bun run audit:tokens`, and the Chrome, Firefox
and Edge builds. Import and export were also run in real Chromium:
`scripts/e2e-import-export.mjs` (41 checks, web at 1280px and the installed layout at 390px: refused
file, preview, import, undo, nothing-new, three downloads, no overflow, no console errors) and
`scripts/e2e-extension-import.mjs` (15 checks with the real MV3 extension: unpaired state, refused
file, preview, import, tags, undo, popup link). Run both on a throwaway vault.

The checks below were last run on 2026-11-24, after the phone redesign:

- `go vet ./...` and `go test ./...` — 135 tests (plus the site name from the public
  suffix list, 2026-11-25), including folder rules,
  tombstones and the change feed, cursor expiry after a purge, idempotent sync
  batches, edit-beats-delete conflicts, the deletion guard, the URL
  re-normalization migration, pairing throttling, the request log (status, reason, device, no key), and removal of cached images
  on every delete path.
- `bun run test` in `web` — 459/459 (2026-11-25, with the cover placeholder: site name, palette
  hash, every palette stop at 3:1 or more against its text, the fit to width, and the swap
  when a cover fails to load). Before that, 429/429 (includes the browser filter and chips,  the scroll-edge opacity mapping, the theme-color selection, the phone palette contrast budget, the shape rules, the tab-bar scroll logic, day grouping and the Detail screen).
- `bun run test` in `extension` — 225/225 (2026-11-24), including a seeded simulation of two
  browsers and the dashboard editing at random (80 seeds × 8 rounds, with and
  without deletions, by default;
  `CONVERGENCE_SEEDS=800 CONVERGENCE_ROUNDS=14` was also run), fault injection
  at every batch and browser write, and a check that no title or address can
  reach the sync log.
- `bun run build` in `web`; `bun run build:chrome`, `bun run build:firefox` and
  `bun run build:edge` in `extension`.
- `bun run audit:tokens` — no raw colors in app or extension source.
- Playwright, real browsers:
  - `scripts/e2e-extension-capture.mjs` — 86 checks in Chrome with the real MV3 service
    worker: the result toast (shown, closed, auto-dismissed, failure reasons, fallback
    to the popup and tooltip), the right-click menu built from a 160+ folder vault
    (no browser errors), saving a page and a link into nested folders, the picker window
    (search, keyboard, new folder rules), the popup's quick save, already-saved and
    update, the omnibox suggestions and Enter, save all tabs, and Keep.
  - `scripts/e2e-extension-sync.mjs` — 61 checks with two Chrome profiles and the
    real MV3 service worker: nested folders, moves and order both ways,
    deletions and restore, edit beats delete, the failsafe with Apply once and
    Cancel, picking another sync folder, notify-only, preview, Receive only,
    Push once, the sync log, backoff, and that bookmarks outside the sync folder
    are never touched.
  - `scripts/e2e-folders.mjs` — 15 checks (folder manager, 390px phone layout).
  - `scripts/e2e-deleted.mjs` — 8 checks (Recently deleted and restore).
  - `scripts/e2e-gestures.mjs` — 16 checks (sheet drag and flick, swipe to
    delete asks first, sliding pills, press, reduced motion; read-only).
  - `scripts/e2e-browser-chips.mjs` — 17 checks at 390px (browser chips on History, Open
    tabs, Library and Search with two paired browsers, and the sheet glass against the tab
    bar; run it on a throwaway vault, it pairs and fills two fake browsers).
  - `scripts/e2e-history-retention.mjs` — 24 checks (the Settings choice at 390px and 1280px, the
    question before deleting, Cancel, confirm, ingest refusing older visits, the History page note;
    writes to the vault).
  - `scripts/e2e-grid-columns.mjs` — 25 checks (2 to 8 columns at 1280px; 390px
    has no slider), `scripts/e2e-morph-corners.mjs` — 14 checks and
    `scripts/e2e-settings-sections.mjs` — 18 checks.
  - `scripts/e2e-motion.mjs` — 33 checks at 1280px and 390px (motion, reduced motion, sliding
    highlights, reveal after a chip press or tab switch, scroll cost under CPU throttling;
    `MOTION_BASELINE_URL` compares with another build on the same vault).
  - `scripts/e2e-offline.mjs` — 10 checks (offline shell, no authenticated
    routes cached).
  - `scripts/pwa-top-check.mjs` — phone scrollbar and top-edge measurements with
    screenshots (not a pass/fail test).
  - Visual baseline (`scripts/.visual`, git-ignored, local): 80 screenshots, Web
    1280px and PWA 390px, light and dark, compared by pixels and by computed
    styles; 80/80 on both after the phone redesign. Before re-recording, the 36 Web
    screenshots matched the old baseline 36/36 in pixels and styles, so the
    redesign did not change the desktop. It needs the same Chromium build that
    recorded the baseline (a different build shifts text widths by under 1px).
  - The earlier web smoke run (21 checks) and extension run (17 checks) of
    2026-11-22 used local scripts that are not in the repository.

See [`docs/browser-matrix.md`](docs/browser-matrix.md) for what was exercised in
a real browser and what remains manual.

## Kiroween and Kiro artifacts

- Spec: [`.kiro/specs/astral-sync/`](.kiro/specs/astral-sync/)
- Steering: [`.kiro/steering/`](.kiro/steering/)
- Hooks: [`.kiro/hooks/`](.kiro/hooks/)
- Demo script: [`docs/demo.md`](docs/demo.md)
- Architecture decisions: [`docs/decisions/`](docs/decisions/)

`.kiro/` is committed at the repository root and is intentionally not ignored.

## License

Apache-2.0. See [LICENSE](LICENSE).

### Third-party disclosures

Built for this submission; no pre-existing AstralSync code.

We learned from a few open source projects and wrote our own versions; no code
was copied:

- [Floccus](https://github.com/floccusaddon/floccus) (MPL-2.0) for the bookmark
  sync approach.
- [Shiori](https://github.com/go-shiori/shiori) (MIT) for how cover images are
  chosen and built.
- [Karakeep](https://github.com/karakeep-app/karakeep) (AGPL-3.0): its importers show the file
  layouts of Pocket, Linkwarden, Omnivore and its own export. We read them to learn the layouts and
  wrote our own parsers; no code was copied.
- Faved and DesignBookmark Motion for a few interface patterns.
- [liquid-glass](https://github.com/archisvaze/liquid-glass) by archisvaze (MIT) for the
  refraction of the phone's glass bars: the Snell's-law displacement map over a squircle
  rim and the specular rim light. `web/src/lib/liquidGlass.ts` is a typed rewrite for any
  box size, checked against the demo's export (same displacement scale at 280x80).
- The phone layout borrows some familiar iOS patterns (tab bar, sheets, a glass
  effect, the system blue). No Apple fonts, icons or assets are included.

Libraries used under their own licenses: the Go standard library,
`google/uuid`, `modernc.org/sqlite` and `golang.org/x` (crypto, net, image);
React, React Router, TanStack Query, Lucide, Vite, vite-plugin-pwa, TypeScript,
Tailwind CSS, class-variance-authority, tailwind-merge, motion, sonner, Vitest, WXT; Geist Sans and Geist Mono via Fontsource, with design tokens based
on Vercel's public Geist system; Docker and Alpine Linux; Playwright for testing.

The PWA install screenshots show cover images and icons the app fetched from the
seeded links (MDN, WXT, Vite, Geist, GitHub); they belong to their owners.
"Kiroween" is used only to name the event.

## Use of AI

All code in this repository was written and generated by AI, using Kiro. The
author's part was to:

- define the product and write the spec with Kiro (requirements, design, tasks)
  and the steering rules;
- steer the work: choose the scope, approve or reject decisions, and say what
  to change;
- judge the result: design taste, wording and what felt right in use;
- test it: run the app in real browsers, report problems, and check the fixes.

The AI also wrote the tests and documentation. Every change was reviewed and
accepted by the author, who is responsible for what is published here.

---

Built with [Kiro](https://kiro.dev).
