# AstralSync

**A self-hosted vault for the links your browsers refuse to share.**
Bookmarks, history, and open tabs in one private, Geist-built dashboard.

AstralSync is a Kiroween 2026 **Frankenstein** entry: a Go + SQLite server, a
React PWA, and a WXT browser extension stitched into one small system you run
yourself. No cloud account, no telemetry, no page content.

![Overview](docs/screenshots/overview.png)

## What works

- **Curated bookmarks** with folders, tags, search, and share-to-Inbox.
- **Android Web Share Target** at `GET /share-target` with URL extraction,
  deduplication, save status, and dashboard redirect.
- **Safari and iOS fallbacks**: a draggable bookmarklet and a copyable iOS
  Shortcut template, both using the same share route.
- **Browser extension pairing** with one-time codes and hashed device keys.
- **Two-way bookmark creation** through a dedicated `AstralSync` folder, leaving
  the rest of the browser tree untouched.
- **Opt-in tab snapshots** and **opt-in history import**, both read-only in the
  dashboard and excluded from private windows.
- **Promote to Bookmark** from history and open tabs.
- **Library** in table, list, card or grid (2 to 8 columns) with sorting, search,
  tags, notes, bulk select (via a Select button), and one plain "⋯" menu per bookmark. Deleting always asks
  first. Covers and icons are fetched once by your server and served from it, so
  viewing the library never contacts the saved sites.
- **Phone app feel** when installed: a navigation bar per screen with a large
  title, a bottom tab bar whose More tab opens a More screen, bottom sheets you
  can drag down to dismiss, swipe a row right to edit (or promote, in History
  and Tabs) or left to delete (with confirmation), and pull down to refresh.
  Every gesture has a menu equivalent. On phones (≤960px) the UI uses an iOS
  glass look with spring motion, push/pop page transitions, press feedback,
  and a cover backdrop; reduced-motion and reduced-transparency are honored. Tab bar and
  navigation-bar capsules add a subtle refraction on Chromium only; other
  engines keep the plain blur.
  Desktop layout is unchanged.
- **Device management**, live/offline heartbeats, and revocation.
- **Geist design system** with light, dark, and system themes, semantic tokens,
  keyboard-visible focus, reduced-motion support, and a restrained stitched-seam
  motif as the only Kiroween flourish.
- **Single binary** serving the API and the built PWA, plus Docker Compose.

### Deliberately out of scope for this MVP

- Bookmark editing, deletion propagation, and folder CRUD in the web UI.
- AI tagging or semantic search. The spec keeps them optional; this build keeps
  keyword search and manual tags working without a provider.
- Safari/iOS extensions. Those platforms use the bookmarklet/Shortcut paths.
- Hosted multi-tenant accounts. AstralSync is one operator and one vault.

## Architecture

```text
┌──────────────────────┐        Bearer device key        ┌────────────────────┐
│ WXT extension        │ ──────────────────────────────▶ │ Go API             │
│ Chrome / Firefox     │   snapshot, bookmarks, tabs,    │ chi-free net/http  │
│ bookmarks/tabs/hist. │   history                       │ sessions + CSRF    │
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
  allowed to mutate bookmarks directly. The only bridge is **Promote**.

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
make build                 # tokens, web, Chrome and Firefox extension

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

docker compose up --build
```

The database lives in the `astralsync-data` volume. The container serves the
PWA and API on port `8080`.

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
   strips trailing prose punctuation and fragments for dedupe, saves to Inbox,
   and redirects to the dashboard.

If the shared text has no URL, the page offers a manual add dialog. If the
session expired, the URL stays in the query string and the page links to login
with a safe `next` path.

## Safari, iOS, and browsers without Share Target

Settings → **One-click bookmarklet**: drag the stitched link to the bookmarks
bar. It opens `/share-target?url=…&title=…` in a short-lived tab.

Settings → **iOS Shortcut fallback**: build a Shortcut with **URL Encode** and
**Open URLs**, using the copied template. The existing PWA session does the
authentication; no separate API token is exposed to iOS.

## Browser extension

```bash
cd extension
bun run build:chrome     # .output/chrome-mv3
bun run build:firefox    # .output/firefox-mv2
```

Load the unpacked build, open **Devices** in the dashboard, generate a one-time
code, then paste it into the extension's Options page.

- The extension reconciles a dedicated **AstralSync** folder under Other
  Bookmarks. It never touches your personal folders.
- Tab snapshots and history are opt-in in Options. Private/incognito windows are
  excluded.
- The popup can save the current tab, run a sync, and show last-sync/error state.
- Device keys are stored in `browser.storage.local`; the server stores only a
  SHA-256 hash. Revoking a device invalidates its key immediately.

## API

All app routes live under `/api` and are also aliased under `/v1` for the
original spec contract. Key endpoints:

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/login` | email + password | Exchange for session + CSRF |
| `GET` | `/api/auth/me` | cookie | Owner and CSRF token |
| `GET` | `/api/overview` | cookie/device | Counts and recent activity |
| `GET`/`POST` | `/api/bookmarks` | cookie+CSRF/device | List/search/sort or create |
| `GET`/`PATCH`/`DELETE` | `/api/bookmarks/{id}` | cookie+CSRF/device | Read, edit title/notes/folder/tags, delete |
| `POST` | `/api/bookmarks/bulk-delete` | cookie+CSRF/device | Delete up to 200 |
| `POST` | `/api/bookmarks/{id}/fetch-metadata` | cookie+CSRF/device | Refresh cover, icon, description |
| `GET` | `/api/bookmarks/{id}/cover`, `/favicon` | cookie/device | Cached image served by this server |
| `GET` | `/api/folders` | cookie/device | Folder tree with counts |
| `GET` | `/api/history` | cookie/device | Read-only timeline |
| `POST` | `/api/history/{id}/promote` | cookie+CSRF/device | Promote to Inbox |
| `GET` | `/api/tabs` | cookie/device | Read-only open tabs |
| `POST` | `/api/tabs/{id}/promote` | cookie+CSRF/device | Promote to Inbox |
| `GET` | `/api/devices` | cookie | Paired devices |
| `POST` | `/api/devices/pairing-code` | cookie+CSRF | One-time code |
| `POST` | `/api/devices/pair` | code | Create device + API key |
| `DELETE` | `/api/devices/{id}` | cookie+CSRF | Revoke |
| `GET` | `/api/sync/snapshot` | device | Folders/bookmarks + cursor |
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
- SQL uses parameters; the SPA fallback resolves inside `web/dist`.
- Only URLs, titles, folder names, tags, and timestamps are stored. Page
  content, cookies, and form data are never read.
- Private/incognito windows are filtered before tab or history ingestion.

## Tests and checks

```bash
make test
# Go API/migrations/idempotency/CSRF/pairing/sync
# Web URL extraction and share-target edge cases (Vitest)
# Extension config invariants (Vitest)

make typecheck
make build
```

Verified in this repository:

- `go test ./...` — 6 API tests, including duplicate share, CSRF, pairing,
  revoked codes, history idempotency, complete tab replacement, and
  bearer-over-cookie precedence.
- `bun run test` in `web` — 10/10.
- `bun run test` in `extension` — 3/3.
- `bun run build` in `web`.
- `bun run build:chrome` and `bun run build:firefox` in `extension`.
- `bun run audit:tokens` — 96 color keys, component references, generated
  variables, and no raw colors in app/extension source.
- Playwright Chromium smoke run — 21 checks: login, overview, bookmark table,
  share save, duplicate handling, settings layout, devices pairing, dark theme,
  accessible names, mobile overflow, and console errors.
- Playwright extension run — 17 checks with the real MV3 service worker:
  pairing, managed-folder pull, local push, opt-in tabs/history, popup save,
  and revocation. This run found and fixed cookie-vs-bearer auth precedence.

See [`docs/browser-matrix.md`](docs/browser-matrix.md) for what was exercised in
a real browser and what remains manual.

## Kiroween and Kiro artifacts

- Spec: [`.kiro/specs/astral-sync/`](.kiro/specs/astral-sync/)
- Steering: [`.kiro/steering/`](.kiro/steering/)
- Hooks: [`.kiro/hooks/`](.kiro/hooks/)
- Submission write-up: [`SUBMISSION.md`](SUBMISSION.md)
- Demo script: [`docs/demo.md`](docs/demo.md)
- Architecture decisions: [`docs/decisions/`](docs/decisions/)

`.kiro/` is committed at the repository root and is intentionally not ignored.

## License

Apache-2.0. See [LICENSE](LICENSE).

Third-party notices and pre-existing work are disclosed in
[`SUBMISSION.md`](SUBMISSION.md).
