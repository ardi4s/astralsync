# API reference

Base URL: `http://localhost:8080`. App routes are available at `/api/...` and
aliased at `/v1/...`.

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

Returns `{ "device": {...}, "apiKey": "st_..." }` once. The code is single-use
and expires after 10 minutes.

## Web session

Send the cookie. Mutations also send `X-CSRF-Token`.

### `GET /api/auth/me`

```json
{ "owner": { "id": "...", "name": "Owner" }, "csrfToken": "csrf_...", "demo": false }
```

### `POST /api/auth/logout`

Deletes the session row and clears the cookie.

### `GET /api/overview`

Counts, recent bookmarks, recent history, devices, last sync time.

### `GET /api/bookmarks?q=&folder=`

`folder` accepts a folder ID or the literal `inbox`. Response:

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
  "folders": [{ "id": "...", "name": "Inbox", "systemKind": "inbox", "count": 3 }],
  "total": 8
}
```

### `POST /api/bookmarks`

```json
{ "url": "https://example.com/", "title": "Example", "folderId": "inbox" }
```

`201` with `{bookmark, created:true}` for a new URL; `200` with
`{bookmark, created:false}` for a duplicate.

### `GET /api/folders`

Folder list with live bookmark counts.

### `GET /api/history?limit=100`

Read-only events with device name.

### `POST /api/history/{id}/promote`

Creates an Inbox bookmark from the event and returns it. The event is unchanged.

### `GET /api/tabs`

Current tab snapshot rows with device name and `lastSeenAt`.

### `POST /api/tabs/{id}/promote`

Creates an Inbox bookmark from the tab. The tab row is unchanged.

### `GET /api/devices`

Paired, non-revoked devices with `online`, `lastSeenAt`, and capabilities.

### `POST /api/devices/pairing-code`

Returns `{ "code": "123456", "expiresAt": "..." }`. Requires CSRF.

### `DELETE /api/devices/{id}`

Revokes a device. Requires CSRF.

## Device bearer

Send `Authorization: Bearer st_...`. No CSRF is needed.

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

Maximum 200 events. Invalid schemes and events older than retention are skipped.
Dedupe is `(device, normalized URL, visitedAt)`. Returns
`{received, accepted, skipped}`.

### `POST /api/sync/tabs`

```json
{
  "complete": true,
  "tabs": [
    { "url": "https://example.com/", "title": "Example", "active": true }
  ]
}
```

Maximum 100 tabs. A complete snapshot replaces the device's active set; an
incomplete one only upserts. Private windows are filtered client-side.

## Bookmark sync (device bearer)

### `GET /api/sync/changes?since=<cursor>&limit=<n>`

Changes after `since`, oldest first, at most 500. Several changes to one item
collapse into its current state. `upsert` carries `folder` or `bookmark`;
`delete` carries the ID and the version it was deleted at.

```json
{ "changes": [{ "cursor": 41, "entityType": "bookmark", "entityId": "…", "operation": "delete", "version": 3 }],
  "cursor": 41, "hasMore": false }
```

A cursor older than the 90-day history answers `410` with code `cursor_expired`;
fetch `/api/sync/snapshot` again.

### `POST /api/sync/ops`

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
`updateBookmark`, `deleteBookmark`, `reorder`. Each result has a `status`:
`applied`, `merged` (a create matched an existing item), `conflict` (a delete
older than the item's last edit: the edit wins), `rejected` or `gone`. Sending a
`clientOpId` again returns the stored result with `replayed: true` for 7 days.
A batch that deletes more than max(5, 20%) of the vault answers `409`
`deletion_guard` with `details.deletes` and `details.limit` unless `confirm` is
true.

### `POST /api/sync/status`

`{ "strategy": "merge|upload|download", "notifyOnly": false, "pending": 0, "ignored": 0, "needsReview": false }`
→ `204`. Counts only; shown on the Devices page.

## Folders and Recently deleted (web session or device)

- `POST /api/folders` `{ "name", "parentId"? }` → `201 { folder }`.
- `PATCH /api/folders/{id}` `{ "name"?, "parentId"?, "position"? }` (`""` is the
  top level). Loops, depth over 8, duplicate sibling names and changes to system
  folders are refused.
- `DELETE /api/folders/{id}` moves the contents to Inbox; `?cascade=true`
  deletes them.
- `GET /api/bookmarks/deleted` → `{ bookmarks, retentionDays: 90 }`.
- `POST /api/bookmarks/{id}/restore` → the bookmark, in its old folder or Inbox;
  `409` when the same address is live again.

## Rate limiting

Not implemented in this MVP. Put a proxy in front for public deployments.

## Bookmark management

All mutations need `X-CSRF-Token` for a web session; a paired device uses its
bearer key instead.

| Request | Body | Result |
|---|---|---|
| `GET /api/bookmarks?q=&folder=&sort=` | | `sort` is `newest` (default), `oldest`, `title_asc`, `title_desc` or `domain`. Unknown values fall back to `newest`. `q` also matches descriptions. |
| `GET /api/bookmarks/{id}` | | One bookmark. |
| `PATCH /api/bookmarks/{id}` | `{"title","description","folderId","tags":[{"name","source"}]}` | Replaces the editable fields and tag set. Title is required, at most 1024 characters; description at most 4096; at most 50 tags. |
| `DELETE /api/bookmarks/{id}` | | `204`. Also deletes cached images. |
| `POST /api/bookmarks/bulk-delete` | `{"ids":[...]}` | 1 to 200 ids. Returns `{"deleted": n}`; unknown or already deleted ids are skipped. |
| `POST /api/bookmarks/{id}/fetch-metadata` | `{}` | `202`. Refreshes description, cover and icon in the background. |
| `GET /api/bookmarks/{id}/cover` | | Cached cover image, or `404`. |
| `GET /api/bookmarks/{id}/favicon` | | Cached icon, or `404`. |

A bookmark's `coverUrl` and `faviconUrl` are same-origin paths to the two image
routes above, or empty when no image could be cached. They are never remote URLs.
