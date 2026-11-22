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
- **Web session**: random 256-bit token in an HttpOnly, SameSite=Lax cookie.
  `Secure` is set when `ASTRALSYNC_PUBLIC_URL` starts with `https://`.
- **CSRF**: a second random token is returned by `/api/auth/me` and must be sent
  as `X-CSRF-Token` on cookie-authenticated mutations.
- **Device API key**: random `st_…` value returned once at pairing. The server
  stores SHA-256 only; revocation sets `revoked_at` and rejects the key
  immediately.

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
- CORS accepts the server's own origin, configured Vite origins, and
  `chrome-extension://` / `moz-extension://`. Arbitrary web origins get 403.
- Response headers include `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, and a restrictive
  permissions policy.
- Extension history/tab ingestion is opt-in; private/incognito tabs are filtered
  before sending.

## Data minimization

Stored: URLs, titles, folder names, tags, timestamps, device name/browser/
platform, hashed credentials.

Not stored: page contents, cookies, form data, screenshots, passwords, or
private-window activity. AI providers are not configured, so no content is sent
anywhere.

## Known gaps

These are deliberate MVP boundaries, documented rather than hidden:

- No rate limiting middleware. Put login/pairing behind a reverse proxy with
  rate limits for a public deployment.
- No CSRF token rotation per request; the token is per session.
- No encrypted-at-rest database. Use full-disk or volume encryption.
- No built-in backup scheduler. See the deployment notes above.
- No audit log export UI.
- The extension does not propagate bookmark deletions yet.

## Reporting

For a public repository, open a private security advisory or contact the
maintainer listed on the repository profile. Do not include live tokens or
personal bookmark data in an issue.

## Fetching and caching remote pages

- Saving a bookmark makes the server request that page to read its title,
  description, cover image and icon. The request has a 10 second timeout, reads
  at most 512 KiB of HTML, and follows at most five redirects. It does not block
  private or loopback addresses, so bookmarking an internal tool works. Only the
  owner or a paired device can trigger it.
- Pages that answer with a bot-check or error page ("Just a moment...", 403) are
  discarded, so their text never becomes a bookmark title.
- Images are limited to 4 MiB (icons 256 KiB), and their type is decided from
  the downloaded bytes. HTML or script served as an image is rejected. SVG is
  accepted only when it is declared and looks like SVG, and every cached image
  is served with `Content-Security-Policy: sandbox`, `nosniff` and
  `Cache-Control: private`.
- File names come from bookmark IDs, validated against a strict pattern, never
  from remote data. Deleting a bookmark deletes its cached files.
- The API never returns the remote image URL, so the browser does not contact the
  bookmarked sites to render the library.
