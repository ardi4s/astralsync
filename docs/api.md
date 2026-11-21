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
  -d '{"token":"YOUR_OWNER_TOKEN"}' \
  http://localhost:8080/api/auth/login
```

Returns the owner and CSRF token, sets the session cookie.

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

## Rate limiting

Not implemented in this MVP. Put a proxy in front for public deployments.
