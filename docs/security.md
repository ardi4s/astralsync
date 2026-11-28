# Security notes

AstralSync is a single-operator, self-hosted vault. The controls are selected for
that shape, not for multi-tenant SaaS.

## Credentials

- **Owner sign-in**: `ASTRALSYNC_OWNER_EMAIL` and `ASTRALSYNC_OWNER_PASSWORD`.
  The server refuses to start when either is empty or the password is shorter
  than 8 characters. No default is compiled in. The password is bcrypt-hashed
  into the database on each start; the environment file keeps it in plain text.
  Login compares against a dummy hash for unknown emails to keep timing similar.
- **Login throttling**: failed sign-ins are counted in memory. After 5 failures
  from one client address, or 20 for one email, within 15 minutes, login answers
  `429` with `Retry-After`, even for the correct password. The per-email limit is
  higher so a stranger cannot easily lock the owner out. A restart clears the
  counters. Behind a reverse proxy set `ASTRALSYNC_TRUST_PROXY=true`, otherwise
  every visitor shares the proxy's address; the client address is then the last
  `X-Forwarded-For` entry, which the proxy appended. With it unset, that header is
  ignored so it cannot be forged to dodge the limit.
- **Request log**: one line per request with method, path, status, duration,
  caller (`auth=device|session`, device id and name) and, for failures, the
  client address, origin, error code and why authentication failed. Query
  strings, request bodies, URLs, titles, passwords, keys, cookies and pairing
  codes are never logged. `ASTRALSYNC_LOG_LEVEL` sets the level; web files and
  health checks appear only at `debug`.
- **Pairing throttling**: wrong or expired pairing codes are counted in memory:
  after 5 from one client address, or 20 from all addresses together, within 15
  minutes, pairing answers `429` with `Retry-After`, even for the right code. A
  code is six digits and lives 10 minutes, so this leaves at most 20 guesses out
  of 1,000,000 per window. The total limit means someone guessing can also
  delay a real pairing for up to 15 minutes; generate a new code afterwards.
  Malformed codes are rejected with `400` and are not counted.
- **Web session**: random 256-bit token in an HttpOnly, SameSite=Lax cookie.
  `Secure` is set when `ASTRALSYNC_PUBLIC_URL` starts with `https://`.
- **CSRF**: a second random token is returned by `/api/auth/me` and must be sent
  as `X-CSRF-Token` on cookie-authenticated mutations.
- **Device API key**: random `st_…` value returned once at pairing. The server
  stores SHA-256 only; revocation sets `revoked_at` and rejects the key
  immediately. A device key can read the vault and create, change and delete
  bookmarks and folders (directly and through `/api/sync/ops`); it cannot pair
  or revoke devices.

## Transport and deployment

- Put the service behind a TLS reverse proxy for any non-local deployment.
- Set `ASTRALSYNC_PUBLIC_URL=https://vault.example.com` so cookies are Secure.
- Restrict the proxy to your own network or add access control; this is a
  personal vault, not a public bookmark site.
- The Go server binds `:8080` by default. Change `ASTRALSYNC_ADDR` if needed.
- SQLite runs in WAL mode. Back up the database file while the service is
  stopped, or use SQLite's online backup API. The Docker volume is the data.

## Request security

- All SQL uses bound parameters.
- JSON bodies are limited to 2 MiB and unknown fields are rejected.
- URLs must parse as `http` or `https`; `javascript:`, `data:`, and `file:` are
  rejected on both client and server.
- The SPA fallback resolves only inside `ASTRALSYNC_WEB_DIST`; missing assets
  return 404 rather than HTML.
- CORS accepts the server's own origin, configured Vite origins, and any
  `chrome-extension://` / `moz-extension://` origin (not only this extension's).
  Arbitrary web origins get 403. A request from an extension still needs a
  device key or the owner's session.
- Response headers include `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, and a restrictive
  permissions policy.
- Extension history/tab ingestion is opt-in; private/incognito tabs are filtered
  before sending.

## Data minimization

Stored: URLs, titles, folder names, tags, notes, timestamps, the page
description read when a bookmark is saved, cached cover and icon images (in
`ASTRALSYNC_MEDIA_DIR`), device name/browser/platform, hashed credentials, the
change log and tombstones of deleted items (90 days), the results of sync
operations (7 days), and per-browser sync status counts.

Not stored: page bodies, cookies, form data, screenshots, passwords, or
private-window activity. The extension's sync log stays in the browser and holds
counts and error kinds only. AI providers are not configured, so no content is
sent anywhere.

The server can read everything it stores. There is no end-to-end encryption.

## History retention

- The owner chooses how long history is kept (1 to 365 days; the web offers 1, 7, 30 and 90). Older
  visits are deleted on a daily maintenance run, and at once when the choice is shortened. Shortening
  asks first with the number of visits at stake (`409 confirm_required`), because it cannot be undone.
- A paired browser may read the setting but not change it. A visit older than the setting is not
  accepted from a browser.
- The log records the days chosen and how many visits were deleted, never an address or a title.

## Import and export

- An import file is read by the server only, through `http.MaxBytesReader`: at most
  `ASTRALSYNC_IMPORT_MAX_MB` (default 10) and 100,000 bookmarks. Larger files answer `413`.
- Only `http` and `https` addresses are imported; `javascript:`, `data:`, `file:` and `place:` are
  skipped and counted. Titles, notes, folder names and tags are cleaned of control characters and cut
  to fixed lengths.
- XML (XBEL) is read with Go's strict decoder: no DTD, no external entity, and an unknown entity is
  an error, so an entity bomb is refused. A test covers it.
- An import is one database transaction. Every row is logged for sync and carries an `import_id`, so
  the import can be undone (to Recently deleted, 90 days).
- Previews are kept in memory for 15 minutes (four at most) and can be applied only by the owner who
  made them.
- The request log records the format and counts, never an address, title, note, tag or file name.
- Export is a download with `Content-Disposition: attachment`, `nosniff` and `no-store`. HTML values
  are escaped; CSV cells that start with `=`, `+`, `-`, `@`, tab or CR get a leading `'`. The file holds
  your addresses and notes in plain text: keep it private.

## Known gaps

These are deliberate MVP boundaries, documented rather than hidden:

- Sync and the other authenticated endpoints are not rate limited; they already
  need a session or a device key. Put a reverse proxy with rate limits in front
  of a public deployment.
- No CSRF token rotation per request; the token is per session.
- No encrypted-at-rest database. Use full-disk or volume encryption.
- No built-in backup scheduler. See the deployment notes above.
- No audit log export UI.

## Reporting

For a public repository, open a private security advisory or contact the
maintainer listed on the repository profile. Do not include live tokens or
personal bookmark data in an issue.

## Fetching and caching remote pages

- Saving a bookmark makes the server request that page to read its title,
  description, cover image and icon. The same happens for bookmarks created by
  sync, restored from Recently deleted, refreshed with "Refresh cover and
  details", and once at start for bookmarks never processed. The request has a
  10 second timeout, reads at most 512 KiB of HTML, and follows at most five
  redirects. A page that answers with a block or bot check is tried once more
  with a browser User-Agent.
- It does not block private or loopback addresses, so bookmarking an internal
  tool works. Only the owner or a paired device can trigger it. Note that the
  cover and icon addresses come from the page itself, so a page can point the
  server at an address on its own network; the result is stored and shown only
  to the owner and paired devices.
- Pages that answer with a bot-check or error page ("Just a moment...", 403) are
  discarded, so their text never becomes a bookmark title.
- Images are limited to 4 MiB (icons 256 KiB), and their type is decided from
  the downloaded bytes. HTML or script served as an image is rejected. SVG is
  accepted only when it is declared and looks like SVG, and every cached image
  is served with `Content-Security-Policy: sandbox`, `nosniff` and
  `Cache-Control: private`.
- File names come from bookmark IDs, validated against a strict pattern, never
  from remote data. Deleting a bookmark deletes its cached files, whether it is
  deleted in the dashboard, through sync or with a folder; the retention purge
  removes any file left from an older version. Restoring it fetches them again.
- The API never returns the remote image URL, so the browser does not contact the
  bookmarked sites to render the library.
