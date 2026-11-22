# Architecture

## Shape

AstralSync is a three-part monorepo:

```text
server/                 Go API, SQLite store, static PWA serving
web/                    React 19 + Vite 8 + Tailwind 4 PWA
extension/              WXT MV3 extension (Chrome/Firefox)
packages/design-tokens/ Geist token source + generated CSS
.kiro/                  spec, steering, hooks
```

The Go process owns authentication, persistence, and the SPA fallback. The PWA
and extension are clients of the same `/api` surface.

## Request flow

### Web session

1. `POST /api/auth/login` receives the owner email and password.
2. The server creates a session row with a random token hash and CSRF token.
3. The browser gets `astralsync_session` as HttpOnly, SameSite=Lax; the CSRF
   token is returned in JSON and kept in memory by the SPA.
4. Reads use the cookie. Mutations use cookie + `X-CSRF-Token`.
5. Logout deletes the session row and clears the cookie.

### Device

1. Web session calls `POST /api/devices/pairing-code`.
2. Extension calls `POST /api/devices/pair` with the six-digit code, name,
   browser, and platform.
3. The server marks the code used and returns a random `st_…` key once.
4. Extension stores the key in `browser.storage.local`; server stores SHA-256.
5. Device requests use `Authorization: Bearer st_…` and bypass CSRF because they
   are not cookie-authenticated. Authentication checks a bearer key before the
   dashboard cookie: an extension request can carry both, and a valid key must
   win. An explicitly invalid key is rejected rather than falling back to the
   cookie, so revocation is immediate even in a signed-in browser.
6. Revocation sets `revoked_at`; auth rejects the key on the next request.

### Share target

The manifest action is `GET /share-target` with `url`, `title`, and `text`
params. The React route:

1. waits for `AuthProvider` to resolve the session;
2. extracts the first valid `http(s)` URL from `url` or `text`;
3. strips trailing prose punctuation and fragments for dedupe;
4. calls `POST /api/bookmarks` with CSRF (fetching `/api/auth/me` if needed);
5. shows a Geist success/duplicate/unauthorized/error state;
6. redirects to `/?shared=1` after 1.8 seconds.

The server re-validates the URL and deduplicates on `(owner, normalized_url)`
with a partial unique index. The API response is `201` for a new bookmark and
`200` with `created: false` for a duplicate.

## Data model

| Table | Purpose |
|---|---|
| `owners` | One operator row |
| `sessions` | Hashed browser sessions + CSRF |
| `folders` | System roots (`bar`, `other`, `inbox`, `mobile`) |
| `bookmarks` | Curated links, soft-delete column, version |
| `bookmark_tags` | Manual/AI tag source |
| `devices` | Paired browsers, hashed keys, heartbeat |
| `history_events` | Read-only timeline, deduped by device+URL+time |
| `tabs` | Latest complete snapshot per device |
| `pairing_codes` | Short-lived, single-use |
| `sync_changes` | Cursor log for future delta sync |

Timestamps are RFC3339 UTC strings. IDs are UUIDv7. SQLite runs with WAL,
foreign keys, and a five-second busy timeout. Migrations are idempotent and
run at startup; `ensureColumn` upgrades early databases.

## Sync model

The MVP keeps the dangerous part small:

- The extension reconciles a **dedicated** `AstralSync` folder under Other
  Bookmarks. Personal folders are never read or rearranged.
- Pull: server snapshot → create missing local bookmarks in the managed folder.
- Push: local-only bookmarks in that folder → `POST /api/bookmarks`.
- Server dedupe makes the push idempotent.
- Tabs are a complete snapshot per device. A complete snapshot replaces the
  device’s active set; incomplete snapshots only upsert.
- History is a bounded batch with `INSERT OR IGNORE` on
  `(device, normalized_url, visited_at)`.
- Private/incognito tabs are filtered in the extension before sending.

The `sync_changes` cursor is exposed in the snapshot for a future delta protocol;
the current extension uses the snapshot directly. Deletion propagation is a
documented limitation.

## Failure behavior

- Server unreachable: popup shows the error and the last successful sync time;
  the extension keeps running.
- Rejected device key: popup says to pair again; no retry storm.
- Invalid shared text: share page offers manual add.
- Expired session: share page preserves the URL and links to login with a safe
  `next`.
- Duplicate bookmark: API returns the existing bookmark and `created: false`.
- SPA refresh on `/share-target`, `/bookmarks`, etc. is handled by the static
  fallback; asset requests that do not exist return 404 rather than HTML.
