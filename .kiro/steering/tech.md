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
- Every request gets one log line from `api.Server.middleware` (status, duration,
  caller, and for 4xx/5xx the error code and why). Level follows status; web
  files and health checks are `debug`. Handlers add counts with
  `logAttrs(r, key, value…)` (ids and counts only, never content); a new
  endpoint that changes data should add its counts. `request_id` in the log
  equals `error.requestId` in the body. `ASTRALSYNC_LOG_LEVEL` sets the level.
- `ASTRALSYNC_OWNER_EMAIL` and `ASTRALSYNC_OWNER_PASSWORD` are required (password at
  least 8 characters, stored only as a bcrypt hash). Never ship a default.
- Failed sign-ins are rate limited per client address and per email.
- Tests use `httptest`, a temporary SQLite file, and real login/pairing flows.
- Import and export (R19): parsers are pure (`internal/transfer`); `ApplyImport` runs in one transaction and logs every row in `sync_changes`; every imported row carries `import_id` so it can be undone. Previews live in memory for 15 minutes. The upload is the raw request body, capped by `ASTRALSYNC_IMPORT_MAX_MB`. Log counts and the format ID only, never an address, title, note, tag or file name. The XML parser must never expand entities. Export escapes per format and guards CSV cells that start with `=`, `+`, `-` or `@`.
- Importer layouts come from each app's documentation or a real export. Reading another project's importer to learn a layout is fine; copying its code is not (Karakeep is AGPL-3.0). If code is ever reused, stop and ask the owner first.

## Web

- React function components and hooks; no class components.
- TanStack Query owns server state; local state is UI-only.
- `web/src/lib/api.ts` is the only fetch layer. Components call typed functions.
- `ApiError` carries status and code.
- All mutations go through the CSRF-aware `mutation()` helper.
- `index.html` carries a first-paint skeleton inside `#root` (inline style, token variables only; skipped on `/login` and `/share-target`) and `components/app/AppShellSkeleton` has the same shape for the session check. Routes sit inside `ErrorBoundary` (the one class component, React has no hook for it), so a render error shows a Reload screen, not a blank page.
- Routes: `/login`, `/share-target`, and the authenticated shell. The share
  target must remain usable without a session and preserve the URL for login.
- Use semantic HTML and labelled controls. Dialogs use the shared `Modal`.
- Do not use raw hex colors, font sizes outside the Geist type scale, or one-off
  buttons. Use `components/ui` and tokens from `@astralsync/design-tokens`.
- Styling is Tailwind 4 utilities (owner decision 2026-11-23). Tokens reach
  Tailwind through `@theme` in `web/src/styles/theme/*.css`; the default
  Tailwind palette is disabled, so only semantic colors exist (`bg-surface`,
  `text-text-muted`). No arbitrary color values (`bg-[#…]`, `rgb(` in a class).
- Each component keeps its classes in a sibling `<Name>.styles.ts` built with
  `cva`, with literal class strings so Tailwind can scan them. Merge with `cn()`
  from `web/src/lib/cn.ts`.
- Two styles, one markup: `web:` (≥961px, flat Geist) and `pwa:` (≤960px, iOS
  glass). `standalone:` is only for installed-app specifics, never for the
  phone look itself. `dark:` follows `data-theme` and the system setting.
- Hand-written CSS is allowed only in `web/src/styles/theme/` (`@theme`,
  `@custom-variant`, `base.css` element defaults in `@layer base`, `density.css`
  desktop control sizes and weights, `utilities.css` for `visually-hidden` and
  `search-glyph`) and `web/src/styles/pwa/` (`@utility` for glass with its
  fallbacks, safe areas, scrollbars, and `colors.css`, the phone colour remap at
  ≤960px: pure white and black pages, blue, yellow and green fills with their
  `on-*` colours, owner decision 2026-11-24). `global.css` is imports only and pulls tokens from
  `@astralsync/design-tokens/tokens.css` (variables only). Keep each file small
  and single-purpose.
- Fonts are Fontsource static weights imported in `web/src/main.tsx`: Geist Sans
  300 to 600 for both layouts, 700 and 800 for the phone titles only, Geist Mono
  300, 400 and 500, and 700 for addresses on the phone's cover placeholder. Adding a
  weight means adding its import there.
- Motion uses the `motion` library (`web/src/lib/motion.ts` holds the spring and
  duration presets; `PLAYED` are the springs as the old CSS played them). No CSS
  keyframes or transitions for gesture-driven motion. Kept as CSS on purpose
  (owner may revisit): the spinner and skeleton loops and the desktop count
  entrance (`theme/animation.css`), the layout morph on View Transition
  pseudo-elements (`theme/view-transition.css`), and colour/opacity state
  transitions as Tailwind `transition-*` utilities.
  Toasts use `sonner` through `web/src/lib/toast.tsx`. Do not add `vaul`.
- `select-none` only on tab bar and navigation-bar controls, never on the body:
  URLs, codes and templates must stay selectable.
- The PWA manifest is `web/public/manifest.webmanifest`. Its share target is
  `GET /share-target` with `title`, `text`, `url`.
- Service worker is `web/src/sw.ts`, built by `vite-plugin-pwa` (`injectManifest`,
  manifest and registration stay hand-written). It precaches hashed assets,
  fonts, icons and `offline.html`; navigations are network-first with one shell
  copy under `/` and `offline.html` as last fallback. The routing rules are in
  `src/sw/route.ts`. Do not cache API responses or authenticated pages.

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
- Quick capture (owner decision 2026-11-24): right-click save with the nested
  folder tree, a keyboard command, the `as` omnibox keyword, save all tabs and
  Keep (promote) from the popup. Extra permissions: `contextMenus` (valid in Firefox as an alias of `menus`)
  and `scripting`. The result of every save is a toast injected into the page
  (Shadow DOM; it writes one element and reads nothing) with a popup fallback,
  never a toolbar badge, which stays the sync status. Result texts never contain
  a URL or title. Menus are rebuilt from a cached folder tree with removeAll then
  create, because the MV3 service worker restarts.
- Import (R19): the extension uploads the file to the vault with its device key and never writes imported bookmarks into the browser; sync carries them into the sync folder. Result texts are fixed and never echo the server's text, an address or a file name. The popup only links to Options, because it closes when the file chooser opens.
- Build Chrome, Firefox and Edge before claiming completion.

## Commands

```bash
bun install
make build
make test
make typecheck
cd server && go test ./...
cd web && bun run test && bun run build
cd extension && bun run test && bun run typecheck && bun run build:chrome && bun run build:firefox && bun run build:edge
bun run audit:tokens
```

## Definition of done

- Spec/design/tasks updated first when behavior changes.
- Tests cover the new validation or idempotency path.
- `go vet ./...`, web typecheck/build, extension typecheck/build all pass.
- No secrets, no raw palette, no misleading UI copy.
- Browser evidence recorded in `docs/browser-matrix.md`.
