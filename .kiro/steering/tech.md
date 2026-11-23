# Tech steering

## Monorepo

- Bun workspaces; one lockfile at the root.
- `server/` is a Go module (`github.com/astralsync/astralsync/server`).
- `web/` is React 19 + Vite 8 + Tailwind 4 + React Router 7.
- `extension/` is WXT 0.21 MV3.
- `packages/design-tokens/` is the only visual token source.

## Go

- Go 1.22. Standard `net/http` with method patterns; no router dependency.
- `modernc.org/sqlite` (pure Go) v1.36.0; `database/sql`; no ORM.
- Store methods take `context.Context` and return typed model values.
- IDs are UUIDv7 strings. Timestamps are RFC3339 UTC strings.
- Migrations are idempotent at startup. Add columns through `ensureColumn` for
  existing databases; never rely on a destructive reset.
- Parameterized SQL only. Partial unique indexes enforce dedupe where possible.
- API routes live under `/api` and are registered again under `/v1`.
- Error envelope: `{"error":{"code","message","requestId"}}`.
- Owner auth: HttpOnly cookie + CSRF. Device auth: `Authorization: Bearer`.
- Mutations from a web session require `X-CSRF-Token`; bearer device requests do
  not.
- Do not log passwords, tokens, cookies, pairing codes, URLs, or request bodies.
- `ASTRALSYNC_OWNER_EMAIL` and `ASTRALSYNC_OWNER_PASSWORD` are required (password at
  least 8 characters, stored only as a bcrypt hash). Never ship a default.
- Failed sign-ins are rate limited per client address and per email.
- Tests use `httptest`, a temporary SQLite file, and real login/pairing flows.

## Web

- React function components and hooks; no class components.
- TanStack Query owns server state; local state is UI-only.
- `web/src/lib/api.ts` is the only fetch layer. Components call typed functions.
- `ApiError` carries status and code.
- All mutations go through the CSRF-aware `mutation()` helper.
- Routes: `/login`, `/share-target`, and the authenticated shell. The share
  target must remain usable without a session and preserve the URL for login.
- Use semantic HTML and labelled controls. Dialogs use the shared `Modal`.
- Do not use raw hex colors, font sizes outside the Geist type scale, or one-off
  buttons (CSS still writes many scale sizes as px literals; prefer the
  `--type-*` tokens in new code; `audit:tokens` checks colors only). Use
  `components/ui` and CSS variables from `@astralsync/design-tokens`.
- Tailwind is available, but app composition lives in `web/src/styles/app.css`
  with semantic classes and tokens.
- The PWA manifest is `web/public/manifest.webmanifest`. Its share target is
  `GET /share-target` with `title`, `text`, `url`.
- Service worker caches the shell and falls back to `offline.html`; do not cache
  API responses or authenticated pages.

## Extension

- WXT entrypoints: `background.ts`, `popup/`, `options/`.
- Use `browser.*`, not `chrome.*`.
- Device key lives only in `browser.storage.local`; never sync storage.
- Bookmark sync is restricted to one sync root. The default root is the managed
  `AstralSync` folder. Owner decision 2026-11-23: the user may pick another root
  folder after an explicit confirmation. The extension must never read, write,
  move or delete anything outside that root, and must never choose the browser's
  top-level root node. A central guard checks every local write against the root.
- Deletions propagate through server tombstones (owner decision 2026-11-23).
  Every run that would delete more than 20% of the items in the root (minimum 5)
  stops for review. A delete that races with an edit loses: the edit wins.
- The two-way sync engine is an independent implementation. Its design is inspired
  by Floccus (three-way diff against a cache, ID mappings, failsafe, resumable
  runs), but no Floccus code is copied (Floccus is MPL-2.0, this repo is
  Apache-2.0). If Floccus code is ever reused, stop and ask the owner first.
- The sync log never records URLs, titles, tokens or tree contents, only counts
  and opaque IDs.
- History and tabs are opt-in; filter `incognito` and non-HTTP(S).
- Suppress bookmark events caused by extension-applied writes to avoid loops
  (tracked by item ID, not by a time window).
- Server sync rules: every folder and bookmark change goes to `sync_changes` in
  the same transaction; tombstones and the change log are kept 90 days and
  operation results 7 days; `/api/sync/ops` refuses a stale delete and a batch
  deleting more than max(5, 20%) without `confirm`.
- Feature-detect bookmark/history/tabs APIs and report a clear warning.
- Build both Chrome and Firefox before claiming completion.

## Commands

```bash
bun install
make build
make test
make typecheck
cd server && go test ./...
cd web && bun run test && bun run build
cd extension && bun run test && bun run typecheck && bun run build:chrome && bun run build:firefox
bun run audit:tokens
```

## Definition of done

- Spec/design/tasks updated first when behavior changes.
- Tests cover the new validation or idempotency path.
- `go vet ./...`, web typecheck/build, extension typecheck/build all pass.
- No secrets, no raw palette, no misleading UI copy.
- Browser evidence recorded in `docs/browser-matrix.md`.
