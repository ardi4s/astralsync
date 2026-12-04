# API reference

Base URL: `http://localhost:8080`. App routes are available at `/api/...` and
aliased at `/v1/...`.

Authentication: most routes accept either the owner's session cookie (mutations
then also need `X-CSRF-Token`) or a paired device's `Authorization: Bearer st_…`
key. Routes marked **web only** refuse a device key; routes marked **device
only** refuse a session.

Every response carries an `X-Request-ID` header (a client may send its own, up
to 80 characters). The server logs the same value as `request_id`, with the
status, the caller and, for failures, the error code.

Errors:

```json
{
  "error": {
    "code": "validation_error",
    "message": "url must use http or https",
    "requestId": "req_..."
  }
}
```

## Public

### `GET /healthz`

```json
{ "status": "ok", "time": "2026-11-22T09:33:33Z" }
```

### `GET /readyz`

Pings SQLite. Returns `503` when the database is unavailable.

### `POST /api/auth/login`

```bash
curl -i -c cookies.txt \
  -H 'content-type: application/json' \
  -d '{"email":"you@example.com","password":"YOUR_PASSWORD"}' \
  http://localhost:8080/api/auth/login
```

Returns the owner and CSRF token, sets the session cookie. Wrong credentials give
`401`. After repeated failures the endpoint gives `429` with a `Retry-After`
header (seconds) and code `rate_limited`, until the oldest counted failure is
15 minutes old.

### `POST /api/devices/pair`

No session required; the pairing code is the credential.

```json
{
  "code": "123456",
  "name": "Chrome on macOS",
  "browser": "Chrome",
  "platform": "macOS"
}
```

`201` with `{ "device": {...}, "apiKey": "st_..." }`, returned once. The code is
single-use and expires after 10 minutes. A code outside 6–12 characters gives
`400`, an unknown or used one `404 pairing_code_not_found`, an expired one
`410 pairing_code_expired`. After 5 wrong or expired codes from one client
address, or 20 from all addresses, within 15 minutes, it answers `429
rate_limited` with `Retry-After`, even for the right code.

## Session and devices (web only)

### `GET /api/auth/me`

```json
{ "owner": { "id": "...", "name": "Owner", "email": "you@example.com" }, "csrfToken": "csrf_...", "demo": false }
```

`demo` is true when the server runs as a public demo (`ASTRALSYNC_DEMO_LOGIN`).

### `GET /api/auth/demo`

No authentication. Only on a public demo server (`ASTRALSYNC_DEMO_LOGIN=true`, R16.11):

```json
{ "email": "demo@example.com", "password": "demo1234", "resetMinutes": 60 }
```

`resetMinutes` comes from `ASTRALSYNC_DEMO_RESET_MINUTES` (0 when unset). The answer is
`Cache-Control: no-store`. Everywhere else the route answers `404 not_found`, and the sign-in
page shows no demo account.

### `POST /api/auth/logout`

Deletes the session row and clears the cookie. `204`. It needs no CSRF token and
answers `204` even without a session.

### `GET /api/devices`

Paired, non-revoked devices with `online`, `lastSeenAt`, capabilities, and
`sync` (the last status the browser reported, see `POST /api/sync/status`).

### `POST /api/devices/pairing-code`

`201` with `{ "code": "123456", "expiresAt": "..." }`. Requires CSRF.

### `DELETE /api/devices/{id}`

Revokes a device. Requires CSRF.

## Library, history and tabs (session or device)

### `GET /api/overview`

`{ counts, recentBookmarks, recentHistory, devices, lastSyncAt }`.

### `GET /api/bookmarks?q=&folder=&tag=`

`folder` accepts a folder ID or the literal `stash`; an unknown folder gives
`404`. At most 500 bookmarks are returned and `total` is the number returned.
Response (shortened; bookmarks also carry `description`, `faviconUrl`,
`coverUrl`, `position`, `siteName` (the short site name for the phone's cover placeholder:
the registrable domain from the public suffix list, capitalised, such as `Exness` for
`my.exness.com`, or the IP address as it is) and `deviceId`/`deviceName`, the paired browser
that first saved it, empty for the dashboard and share target; folders `parentId`, `position` and `version`):

```json
{
  "bookmarks": [
    {
      "id": "...",
      "title": "Go by Example",
      "url": "https://gobyexample.com/",
      "folderId": "...",
      "folderName": "Bookmarks bar",
      "tags": [{ "name": "go", "source": "manual" }],
      "createdAt": "...",
      "updatedAt": "...",
      "version": 1
    }
  ],
  "folders": [{ "id": "...", "name": "Stash", "systemKind": "stash", "count": 3 }],
  "total": 8
}
```

### `POST /api/bookmarks`

```json
{ "url": "https://example.com/", "title": "Example", "folderId": "stash",
  "tags": [{ "name": "design", "source": "manual" }] }
```

`201` with `{bookmark, created:true}` for a new URL; `200` with
`{bookmark, created:false}` for a duplicate. `url` is at most 8192 characters and
`title` 1024; an unknown folder gives `404`. `tags` is optional: at most 50, each
at most 64 characters (`400` otherwise); blank names are dropped and `source`
defaults to `manual`. A duplicate keeps its tags and gains the new ones.

### `GET /api/tags`

`{"tags":[{"name":"design","count":3}, …]}`: every tag on a live bookmark and how
many bookmarks carry it, most used first, then by name. `GET /api/bookmarks?tag=design`
lists them (compared without case).

### `GET /api/folders`

Folder list with live bookmark counts.

### `POST /api/history/{id}/promote`

Creates a Stash bookmark from the event: `201 {bookmark, created:true}`, or
`200 {bookmark, created:false}` when the address is already saved. `404` for an
unknown event, `422` when it has no http(s) address. The event is unchanged.

### `GET /api/history?limit=100`

Read-only events with device name. `?limit=` is how many of the newest visits to return: 100 by default, at most 2000 (a larger value gives
2000; zero, negative or not a number gives the default). The answer is `{ events, total }`, where `total`
is every visit the vault holds, so a list can say "latest 500 of 688".

### `GET /api/tabs`

Current tab snapshot rows with device name and `lastSeenAt`. History events and tabs also carry
`bookmarked` (true when a live bookmark already has that address), so a list can show a row as kept.

### `POST /api/tabs/{id}/promote`

Same as keeping a history event (the UI says Keep; the route keeps its original name). The tab row is unchanged.

### `GET /api/sync/snapshot`

```json
{
  "bookmarks": [],
  "folders": [],
  "cursor": 0,
  "serverTime": "..."
}
```

### `POST /api/sync/history`

```json
{
  "events": [
    {
      "url": "https://example.com/",
      "title": "Example",
      "visitedAt": "2026-11-22T09:00:00Z"
    }
  ]
}
```

**Device only.** 1 to 200 events. `visitedAt` is RFC 3339 and defaults to now.
Events with a non-http(s) address, a bad timestamp, a time more than 5 minutes
ahead or older than retention are skipped; if none is left the answer is `400`.
Dedupe is `(device, normalized URL, visitedAt)`. Returns
`{received, accepted, skipped}`: `skipped` counts invalid events, while
duplicates only lower `accepted`.

### `POST /api/sync/tabs`

```json
{
  "complete": true,
  "tabs": [
    { "url": "https://example.com/", "title": "Example", "active": true }
  ]
}
```

**Device only.** Maximum 100 tabs. A complete snapshot replaces the device's active set; an
incomplete one only upserts. Private windows are filtered client-side.

## Bookmark sync

### `GET /api/sync/changes?since=<cursor>&limit=<n>`

Changes after `since`, oldest first, at most 500. Several changes to one item
collapse into its current state. `upsert` carries `folder` or `bookmark`;
`delete` carries the ID and the version it was deleted at.

```json
{ "changes": [{ "cursor": 41, "entityType": "bookmark", "entityId": "…", "operation": "delete", "version": 3 }],
  "cursor": 41, "hasMore": false }
```

A cursor older than the 90-day history answers `410` with code `cursor_expired`;
fetch `/api/sync/snapshot` again. `since` and `limit` must be non-negative and
positive integers, otherwise `400`.

### `POST /api/sync/ops`

**Device only.**

```json
{ "confirm": false,
  "ops": [
    { "clientOpId": "r1-1", "type": "createFolder", "name": "Reading", "parentId": "" },
    { "clientOpId": "r1-2", "type": "createBookmark", "url": "https://go.dev/", "title": "Go", "folderRef": "r1-1" },
    { "clientOpId": "r1-3", "type": "deleteBookmark", "id": "…", "baseVersion": 2 },
    { "clientOpId": "r1-4", "type": "reorder", "parentId": "…", "children": [{ "type": "bookmark", "id": "…" }] }
  ] }
```

Types: `createFolder`, `updateFolder`, `deleteFolder`, `createBookmark`,
`updateBookmark`, `deleteBookmark`, `reorder`. A batch holds 1 to 200
operations with unique `clientOpId`s; an empty batch, a duplicate ID or an
unknown type gives `400`. The reply is `{ results, cursor }`, one result per
operation with `clientOpId`, `status`, and where relevant `id`, `version`,
`parentId`, `position`, `created`, `moved`, `stale`, `message` and `replayed`.
`status` is `applied`, `merged` (a create matched an existing item), `conflict`
(a delete older than the item's last edit, so the edit wins, or a clash with
existing data such as a taken address), `rejected` (a rule, such as a system
folder) or `gone`. Sending a `clientOpId` again returns the stored result with
`replayed: true` for 7 days.
A batch that deletes more than max(5, 20%) of the vault answers `409`
`deletion_guard` with `details.deletes` and `details.limit` unless `confirm` is
true.

### `POST /api/sync/status`

**Device only.** `{ "strategy": "merge|upload|download", "notifyOnly": false, "pending": 0, "ignored": 0, "needsReview": false }`
→ `204`. Counts only; shown on the Devices page.

## Folders and Recently deleted (web session or device)

- `POST /api/folders` `{ "name", "parentId"?, "position"? }` → `201 { folder }`.
  A duplicate sibling name gives `409`, a change to a system folder `422`, other
  rule breaks `400`.
- `PATCH /api/folders/{id}` `{ "name"?, "parentId"?, "position"? }` (`""` is the
  top level). Loops, depth over 8, duplicate sibling names and changes to system
  folders are refused.
- `DELETE /api/folders/{id}` moves the contents to Stash; `?cascade=true`
  deletes them.
- `GET /api/bookmarks/deleted` → `{ bookmarks, retentionDays: 90 }`.
- `POST /api/bookmarks/{id}/restore` → `{bookmark, created:false}`, in its old
  folder or Stash; `409` when the same address is live again.
- `DELETE /api/bookmarks/deleted/{id}` removes one deleted bookmark for good and
  `DELETE /api/bookmarks/deleted` empties Recently deleted: `{ purged }`. Web session with CSRF
  only (a device key is refused). Live bookmarks are never touched (`404` for one). It cannot be
  undone; browsers that have not synced yet still receive the deletion.

## Import and export (web session or device)

### `POST /api/import/preview`

The request body is the file itself (any content type). Query: `format` (an importer ID, to override
detection) and `parentId` (a folder to import into; default top level). Reads and plans, writes nothing.

```json
{
  "previewId": "imp_…", "format": {"id": "netscape-html", "label": "…"}, "formats": [{"id": "…", "label": "…"}],
  "counts": {"folders": 2, "total": 5, "new": 3, "tags": 4, "skipped": {"already_in_vault": 1, "unsupported_scheme": 1}},
  "samples": [{"title": "…", "url": "…", "folder": "…"}], "expiresAt": "…"
}
```

Errors: `422 unknown_format`, `422 unreadable_file`, `413 file_too_large` (limit `ASTRALSYNC_IMPORT_MAX_MB`),
`400 validation_error` (empty file, unknown `format`, folder too deep), `404 not_found` (unknown `parentId`).
A preview is kept in memory for 15 minutes (at most four).

### `POST /api/import`

`{"previewId": "imp_…", "name": "optional folder name"}`. Applies the preview in one transaction into a new
folder (default `Imported <date>`) and answers `201 {"import": {"id", "rootFolderId", "folders", "bookmarks", "duplicates"}}`.
`410 preview_expired` when the preview is gone or used; `422 nothing_to_import` when nothing is new.

### `DELETE /api/import/{id}`

Moves the import's bookmarks to Recently deleted and removes the folders it created that are now empty.
`200 {"undone": {"bookmarks", "folders"}}`; `409 conflict` when already undone; `404` for an unknown import.

### `GET /api/export`

Query: `format` = `netscape-html` (default), `csv` or `astralsync-json`; `folderId` limits it to a folder
and its subfolders. A file download (`Content-Disposition: attachment`). No history, tabs, covers or deleted items.

## Settings (web session; a paired device may read)

### `GET /api/settings`

`{ "historyRetentionDays": 30 }`: visits older than this many days are deleted. Until the owner
chooses, it is `ASTRALSYNC_HISTORY_RETENTION_DAYS` (default 30).

### `PATCH /api/settings`

`{ "historyRetentionDays": 7, "confirm": false }`. The value is 1 to 365 (`400` otherwise); the web offers
1, 7, 30 and 90. When the change would delete visits and `confirm` is not `true`, nothing changes and the
answer is `409 confirm_required` with the count in its message ("Visits older than 7 days will be
deleted: 412 of 688."). With `confirm` the setting changes and those visits are deleted: `200
{ "historyRetentionDays": 7, "deleted": 412 }`. A visit older than the setting is refused on ingest
(`/api/sync/history`), and the daily maintenance run deletes what has since aged out. Bookmarks are never
touched.

## Rate limiting

Only `POST /api/auth/login` is limited: 5 failures per client address or 20 per
email within 15 minutes, counted in memory, then `429 rate_limited` with
`Retry-After`. `POST /api/devices/pair` is limited to 5 wrong or expired codes
per client address and 20 in total within 15 minutes. Sync and the other
authenticated endpoints are not limited; put a proxy with rate limits in front
of a public deployment.

## Bookmark management

All mutations need `X-CSRF-Token` for a web session; a paired device uses its
bearer key instead.

| Request | Body | Result |
|---|---|---|
| `GET /api/bookmarks?q=&folder=&sort=` | | `sort` is `newest` (default), `oldest`, `title_asc`, `title_desc` or `domain`. Unknown values fall back to `newest`. `q` also matches descriptions. |
| `GET /api/bookmarks/{id}` | | One bookmark. |
| `PATCH /api/bookmarks/{id}` | `{"title","description","folderId","tags":[{"name","source"}]}` | Replaces the editable fields and tag set. Title is required, at most 1024 characters; description at most 4096; at most 50 tags. |
| `DELETE /api/bookmarks/{id}` | | `204`. Moves it to Recently deleted and deletes cached images (as every delete path does). |
| `POST /api/bookmarks/bulk-delete` | `{"ids":[...]}` | 1 to 200 ids. Returns `{"deleted": n}`; unknown or already deleted ids are skipped. |
| `POST /api/bookmarks/{id}/fetch-metadata` | `{}` | `202`. Refreshes description, cover and icon in the background. |
| `GET /api/bookmarks/{id}/cover` | | Cached cover image, or `404`. |
| `GET /api/bookmarks/{id}/favicon` | | Cached icon, or `404`. |

A bookmark's `coverUrl` and `faviconUrl` are same-origin paths to the two image
routes above, or empty when no image could be cached. They are never remote URLs.
