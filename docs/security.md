# Security notes

AstralSync is a single-operator, self-hosted vault. The controls are selected for
that shape, not for multi-tenant SaaS.

## Credentials

- **Owner bootstrap token**: `ASTRALSYNC_ADMIN_TOKEN`. The server refuses to
  start when it is empty. No default is compiled in. Generate at least 32 random
  bytes (`openssl rand -hex 32`).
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
