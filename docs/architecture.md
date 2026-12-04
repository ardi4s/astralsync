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
4. shows a review form (title, folder, tags) and saves nothing yet;
5. on **Save** or **Save and open** calls `POST /api/bookmarks` once with title, folder and tags,
   with CSRF (fetching `/api/auth/me` if needed);
6. after **Save**, shows the saved or duplicate state and closes the window after 900 ms
   (`lib/afterSave.ts`; a window the browser will not let a script close keeps the result on
   screen); after **Save and open**, opens `/bookmarks?folder=<id>`. Unauthorized and error
   states stay, with Try again.

The server re-validates the URL and deduplicates on `(owner, normalized_url)`
with a partial unique index. The API response is `201` for a new bookmark and
`200` with `created: false` for a duplicate.

## Data model

| Table | Purpose |
|---|---|
| `owners` | One operator row |
| `sessions` | Hashed browser sessions + CSRF |
| `folders` | System folders (`bar`, `other`, `stash`, `mobile`) and nested custom folders; position, version, soft delete |
| `bookmarks` | Curated links, soft-delete column, version |
| `bookmark_tags` | Manual/AI tag source |
| `devices` | Paired browsers, hashed keys, heartbeat |
| `history_events` | Read-only timeline, deduped by device+URL+time |
| `tabs` | Latest complete snapshot per device |
| `pairing_codes` | Short-lived, single-use |
| `sync_changes` | Change feed for sync: every folder and bookmark change, with tombstones (90 days) |
| `sync_meta` | How far each owner's change feed was purged; older cursors get `410` |
| `sync_ops` | Stored results of device operations, so a retry is answered, not re-applied (7 days) |
| `imports` | One row per applied import, so it can be undone (R19); imported rows carry its `import_id` |
| `store_migrations` | One-time data migrations already applied |

Timestamps are RFC3339 UTC strings. IDs are UUIDv7. SQLite runs with WAL,
foreign keys, and a five-second busy timeout. Migrations are idempotent and
run at startup; `ensureColumn` upgrades early databases.

## Sync model

Bookmark sync works inside one browser folder, chosen per browser (the
`AstralSync` folder by default). The engine in `extension/src/lib/sync/` runs:

1. **Pull** the vault: the change feed since the stored cursor
   (`GET /api/sync/changes`), or a snapshot on the first run or when the cursor
   has expired (`410 cursor_expired`).
2. **Scan** the browser folder into the vault's ID space using the stored
   mapping. Unmapped items are matched by URL or folder name; separators,
   non-http(s) addresses and duplicates are ignored and reported.
3. **Merge** three ways against the tree both sides agreed on last time. One side
   changed: it wins. Both changed: the vault wins, except that an edit beats a
   deletion. System folders keep the vault's name and place. Loops from
   concurrent moves are broken; orphans go to Stash.
4. **Failsafe**: more than max(5, 20%) deletions or additions stop the run before
   anything is written, unless the owner approved it or the run continues an
   interrupted one.
5. **Push** to the vault in idempotent batches (`POST /api/sync/ops`, one
   `clientOpId` per operation, `baseVersion` for conflicts), parents first,
   deletes last. Refused changes are undone locally.
6. **Apply** to the browser through `BrowserLocalTree`, which refuses any item
   outside the sync folder.
7. **Remember** the agreed tree, the mapping and the cursor, only after both sides
   were written.

One-way strategies reuse the same merge with the losing side as the base. Plan
only (notify-only, preview) stops after step 3.

The server keeps every change in `sync_changes` and tombstones for 90 days;
`sync_ops` stores operation results for 7 days so a retry is answered, not
re-applied. Tabs and history are unchanged:

- Tabs are a complete snapshot per device. A complete snapshot replaces the
  device’s active set; incomplete snapshots only upsert.
- History is a bounded batch with `INSERT OR IGNORE` on
  `(device, normalized_url, visited_at)`.
- Private/incognito tabs are filtered in the extension before sending.

## Failure behavior

- Server unreachable: popup shows the error and when it retries (1, 2, 4…
  minutes, up to an hour); Sync now or the browser coming back online retries at
  once.
- Interrupted sync: nothing is remembered until both sides are written, and
  operations are replayable, so the next run finishes the work without
  duplicates.
- Rejected device key: popup says to pair again; no retry storm.
- Invalid shared text: share page offers manual add.
- Expired session: share page preserves the URL and links to login with a safe
  `next`.
- Duplicate bookmark: API returns the existing bookmark and `created: false`.
- SPA refresh on `/share-target`, `/bookmarks`, etc. is handled by the static
  fallback; asset requests that do not exist return 404 rather than HTML.
