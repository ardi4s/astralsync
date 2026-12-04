# Implementation Plan — AstralSync

**Status snapshot:** 2026-11-22, with the 2026-11-23 sync work at the end.
**Scope:** delivered MVP for Kiroween 2026 (Frankenstein).
**Rule:** a checkbox is checked only when the code and its verification are in
this repository. Deferred work is listed explicitly rather than silently marked
done or deleted.

The original ten-day plan described delta sync, tombstones, and AI search.
Those are larger than the submitted slice. The delivered architecture is
React 19 + Vite 8, uses `GET /share-target`, and keeps the curated and ephemeral
planes separate. The deviations are recorded in `docs/decisions/` and in the
requirements note.

## Delivered and verified

### M0 — Foundation

- [x] **0.1 Initialize the monorepo**
  - Root `README.md`, Apache-2.0 `LICENSE`, `.gitignore`, `.env.example`.
  - `server/`, `web/`, `extension/`, `packages/design-tokens/`, `docs/`.
  - `.kiro/` is at the root and is not ignored.
  - _Requirements: R16.1, R16.2, R16.3_

- [x] **0.2 Commit the Kiro spec, steering, and hooks**
  - `.kiro/specs/astral-sync/{requirements,design,tasks}.md`.
  - `.kiro/steering/{product,tech,structure,geist}.md`.
  - `.kiro/hooks/*.json` with Go format/test, web typecheck, and spec
    traceability hooks; documented in `.kiro/hooks/README.md`.
  - _Requirements: R16.2, R16.8_

- [x] **0.3 Scaffold the Go server**
  - `cmd/astralsync`, config loader, structured logger, request ID, graceful
    shutdown, `GET /healthz`, `GET /readyz`.
  - Fail-fast when `ASTRALSYNC_OWNER_EMAIL` or `ASTRALSYNC_OWNER_PASSWORD` is empty.
  - _Requirements: R1.1, R1.4, R14.7_

- [x] **0.4 Design tokens and the React PWA**
  - Geist tokens generated from `packages/design-tokens/tokens.json`.
  - React 19 + Vite 8 + Tailwind 4 + React Router 7.
  - Routes: `/`, `/bookmarks`, `/history`, `/tabs`, `/devices`, `/search`,
    `/settings`, `/login`, `/share-target`, not-found, offline.
  - _Requirements: R9.1, R15.1–R15.4_
  - _Deviation: React SPA in `docs/decisions/0001-react-vite.md`._

- [x] **0.5 Scaffold the WXT extension**
  - Chrome MV3 and Firefox MV2 builds; background service worker, popup,
    options.
  - Icons at 16/32/48/96/128; builds pass for both targets.
  - _Requirements: R12.1, R12.4, R12.8_

- [x] **0.6 Add local commands and CI**
  - `Makefile`, `Dockerfile`, `docker-compose.yml`, `.dockerignore`.
  - GitHub Actions runs Go tests/vet, web tests/typecheck/build, and extension
    tests/typecheck/builds.
  - _Requirements: R16.7_

- [x] **0.7 Deterministic seed**
  - Four folders, 8 bookmarks, 8 history events, 4 open tabs, 2 devices.
  - Seed only runs on an empty database.
  - _Requirements: R16.5_

### M1 — Auth, Pairing, and Curated Data

- [x] **1.1 SQLite and migrations**
  - `modernc.org/sqlite`, WAL, foreign keys, busy timeout, embedded migration
    runner, idempotent `ensureColumn` upgrades.
  - _Requirements: R1.2, R1.3, R14.6_

- [x] **1.2 Owner sign-in, session, and CSRF**
  - `POST /api/auth/login` (owner email and password, bcrypt hash), `POST
    /api/auth/logout`, `GET /api/auth/me`.
  - Failed sign-ins are throttled: `429` with `Retry-After` after 5 failures per
    client address or 20 per email within 15 minutes (R2.3).
  - HttpOnly, SameSite=Lax session cookie; CSRF token returned by `/me` and
    required on cookie mutations.
  - `Secure` cookie when the public URL is HTTPS.
  - _Requirements: R2.1–R2.5, R13.1–R13.3_

- [x] **1.3 Device pairing, hashed keys, and revocation**
  - Short-lived six-digit one-time code; `POST /api/devices/pair`.
  - Random `st_…` key returned once; SHA-256 stored; prefix for display.
  - `DELETE /api/devices/{id}` revocation; immediate next-request rejection.
  - Bearer keys take precedence over the dashboard cookie; invalid bearer does
    not fall back to the cookie. Covered by a test.
  - _Requirements: R2.5–R2.10, R13.3, R13.4_

- [x] **1.4 Curated schema and API**
  - `folders`, `bookmarks`, `bookmark_tags`, `sync_changes`.
  - Folder counts, bookmark list/search/create, tags, Stash default.
  - _Requirements: R3.1–R3.6_

- [x] **1.5 Snapshot endpoint**
  - `GET /api/sync/snapshot` returns folders, bookmarks, cursor, server time.
  - _Requirements: R4.1, R5.3_

- [x] **1.6 URL normalization and share dedupe**
  - HTTP(S) only; cap lengths; lowercase host, default ports, fragment removed,
    trailing slash normalized.
  - Partial unique index on owner + normalized URL; duplicate returns `200`
    with `created:false`.
  - _Requirements: R3.5, R10.3, R10.4, R10.7_

- [x] **1.7 Integration tests**
  - Login/CSRF, duplicate share, pairing, bearer access, pairing-code reuse,
    history dedupe, complete tab replacement, validation/search.
  - _Requirements: R14.5, R16.7_

### M3 — Extension Foundation

- [x] **3.1 Capability-aware browser adapter**
  - Feature-detects `bookmarks`, `history`, and `tabs`; missing APIs produce a
    warning rather than a crash.
  - _Requirements: R12.4, R12.5_

- [x] **3.2 Managed bookmark folder** (superseded by S8: the folder can be chosen)
  - Creates/reuses **AstralSync** under Other Bookmarks (or the first available
    root); never touches personal folders.
  - _Requirements: R4.6, R12.3_

- [x] **3.3 Pairing and secure storage**
  - Options status, pairing form, test connection, disconnect.
  - Device key only in `storage.local`; server keeps only the hash.
  - _Requirements: R2.5, R13.4_

- [x] **3.4 Snapshot reconciliation and create push** (superseded by S6–S9)
  - Pull server bookmarks into the managed folder; push local-only URLs to the
    server; server dedupe makes retries safe.
  - Suppresses bookmark events caused by extension writes to avoid loops.
  - _Requirements: R4.1, R4.2, R4.6, R4.8, R4.12_

- [x] **3.5 Scheduler and status**
  - One-minute alarm, event-triggered debounced sync, popup last-sync/error,
    counts, badge.
  - _Requirements: R4.11_

- [x] **3.6 Popup and options**
  - Save this tab, Sync now, Options, dashboard link.
  - Sync-scope toggles; tabs/history opt-in.
  - _Requirements: R4.11, R12.8_

- [x] **3.7 Extension tests and real-browser E2E**
  - Vitest config invariants; Playwright persistent context with real MV3
    service worker: pair, pull 8, push local, opt-in tabs/history, popup save,
    revoke. (2026-11-22, local one-off script, not in the repository.)
  - _Requirements: R14.5, R16.7_

### M4 — History and Tabs

- [x] **4.1 History schema and ingest**
  - `history_events` with normalized URL, visited time, device, title.
  - `POST /api/sync/history`, max 200, invalid schemes skipped, dedupe by
    `(device, normalized URL, visited time)`.
  - _Requirements: R6.1–R6.4, R6.10_

- [x] **4.2 Opt-in history collector**
  - Default off; imports up to 7 days on first run, then a cursor window.
  - _Requirements: R6.1, R6.9_

- [x] **4.3 Tabs schema and complete snapshot**
  - `POST /api/sync/tabs`; `complete:true` replaces only that device's set.
  - HTTP(S) only; private tabs filtered client-side.
  - _Requirements: R7.1–R7.4, R7.9_

- [x] **4.4 Promote from history/tabs**
  - Server creates a Stash bookmark; source row stays read-only.
  - _Requirements: R6.8, R8.1–R8.5_

- [x] **4.5 Read-only UI**
  - History timeline and Open tabs grouped by device, text filter, promote
    action and pending state.
  - _Requirements: R6.8, R7.6, R8_

- [x] **4.6 Capability documentation**
  - Browser matrix records PWA-only Chrome Android and no Safari/iOS extension.
  - _Requirements: R12.1–R12.7_

### M5 — Web Dashboard

- [x] **5.1 Geist shell and navigation**
  - Sidebar, topbar, mobile drawer, skip link, page header, stitched seam.
  - _Requirements: R9.1, R15.1–R15.8_

- [x] **5.2 Login and session guard**
  - Owner email and password login, route guard, logout, `next` path handling.
  - _Requirements: R2.1–R2.4_

- [x] **5.3 Typed API and query layer**
  - Single fetch layer, `ApiError`, CSRF-aware mutations, React Query caches.
  - _Requirements: R9.2, R13.7_

- [x] **5.4 Overview**
  - Counts, recently saved, paired devices, recent activity, quick actions.
  - _Requirements: R9.1_

- [x] **5.5 Bookmarks and search**
  - Folder rail, table, tags, keyword search, add dialog.
  - _Requirements: R3.2, R9.2, R9.6 (keyword only)_

- [x] **5.6 History and tabs pages**
  - Timeline/list, filter, Promote to Stash, read-only labeling.
  - _Requirements: R6.8, R7.6, R8_

- [x] **5.7 Devices**
  - Device rows, heartbeat/online state, pairing modal with code copy, revoke.
  - _Requirements: R2.6–R2.10, R9.5_

- [x] **5.8 Settings and share fallbacks**
  - Theme light/dark/system, Android guide, draggable bookmarklet, iOS Shortcut
    guide/template, logout.
  - _Requirements: R9.7, R10.8, R10.9, R15.9_

- [x] **5.9 Responsive and accessibility pass**
  - 390px layout with no overflow; labelled controls; focus visible; reduced
    motion; dialogs trap and restore focus.
  - _Requirements: R15.8, R15.10, R15.11_

### M6 — PWA and Share Target

- [x] **6.1 Manifest and icons**
  - Name, short name, start URL, standalone, theme, 192/512/maskable/apple
    icons, Share Target registration.
  - _Requirements: R10.1, R10.2_

- [x] **6.2 GET `/share-target`**
  - Extracts first valid `http(s)` URL from `url` or `text`, strips trailing
    prose punctuation/fragments, creates Stash bookmark with cookie + CSRF,
    reports saved/duplicate/unauthorized/invalid.
  - Redirects to `/?shared=1`.
  - _Requirements: R10.3–R10.7, R10.9_

- [x] **6.3 Service worker and offline page**
  - Precache shell/icons/offline page; network-first API, no authenticated API
    cache. Offline route explains the state.
  - _Requirements: R10.6_

- [x] **6.4 Bookmarklet and iOS Shortcut**
  - Real `javascript:` href set after mount; copy actions; iOS URL Encode +
    Open URLs template using the existing PWA session.
  - _Requirements: R10.8, R12.6, R12.7_

- [x] **6.5 Share tests**
  - URL extraction cases, punctuation, invalid schemes, duplicates, missing
    session, mobile layout.
  - _Requirements: R14.5, R10.7_

### M7 — Verification and Hardening

- [x] **7.1 Web Playwright smoke** (local one-off script, not in the repository)
  - 21 checks: login, overview, table, share save/duplicate, settings layout,
    devices pairing, dark theme, accessible names, mobile overflow, console.
  - _Requirements: R14.5, R15.10_

- [x] **7.2 Extension Playwright E2E** (local one-off script, not in the repository; superseded by `scripts/e2e-extension-sync.mjs`)
  - 17 checks with real MV3 worker; see `docs/browser-matrix.md`.
  - _Requirements: R14.5, R16.7_

- [x] **7.3 Security pass**
  - Bearer precedence, CSRF, origin allow-list, parameterized SQL, SPA
    containment, data minimization, no secrets in logs.
  - _Requirements: R13.1–R13.5, R13.7, R13.8, R13.10, R13.12_ (R13.6 app CSP and
    R13.11 export/delete are deferred; only cached images get a CSP)

- [x] **7.4 Build and type gates**
  - `go test ./...`, `go vet ./...`, web tests/typecheck/build, extension
    tests/typecheck/build:chrome/build:firefox.
  - _Requirements: R16.7_

### M8 — Demo and Submission Materials

- [x] **8.1 README and submission text**
  - README: English quick start, architecture, feature list, security, tests,
    Kiro artifact links, third-party disclosures. The Devpost description and
    Kiro write-up are drafted locally (git-ignored `SUBMISSION.md`).
  - _Requirements: R16.3, R16.4, R16.6_

- [x] **8.2 Demo script and video script**
  - `docs/demo.md`; the video script is a local, git-ignored draft.
  - _Requirements: R16.5_

- [x] **8.3 Screenshot evidence**
  - `docs/screenshots/` with overview, bookmarks, share save/duplicate,
    settings, devices, dark, mobile, extension popup/options.
  - _Requirements: R15.10_

- [x] **8.4 Repository audit**
  - `.kiro/` not ignored; license present; no secrets; no unlicensed assets.
  - _Requirements: R16.2, R16.6_

- [ ] **8.5 Publish the public video**
  - Script and local recording workflow are ready; a public URL must be added
    before Devpost submission.
  - _Requirements: R16.6_

- [ ] **8.6 Push the public repository and submit**
  - The working tree is complete but the remote URL and submission form are
    operator actions.
  - _Requirements: R16.1, R16.4_

## Deferred by design

These are not claimed as complete:

Delivered later by R17 (S4–S7), with recorded deviations:

- **Delta pull (R4.4).** Change feed with a cursor and `hasMore`.
- **Deletion and conflicts (R5).** Tombstones and Recently deleted. Deviations:
  a delete older than an edit is refused, so the edit wins (R5.4); both-sides
  edits resolve per field with the vault winning, not record-level
  last-writer-wins (R5.4, R5.5); an expired cursor answers `410 cursor_expired`
  instead of `reset_required` (R5.6); tombstones are kept 90 days, not 30
  (R5.2).
- **R3.9 reversed (2026-11-22 follow-up).** The server fetches saved pages and
  their cover and icon images itself and caches them, so the library never
  contacts the saved sites; see `docs/security.md` for the limits.
- **R4.9 replaced.** Instead of a queue of pending operations, each run
  recomputes a three-way diff from stored state and resumes an interrupted run
  with idempotent operations. Cursor acknowledgement (R4.10) is not used.

Still deferred:

- [ ] **Offline share replay (R10.5).** The service worker has an offline page,
  not a queued mutation log.
- [ ] **History retention purge and settings (R6.6, R6.7).** Rows are stored;
  no maintenance job runs. (The 90-day purge covers tombstones, the change log
  and sync operation results only.)
- [ ] **Tabs TTL cleanup (R7.3, R7.8).** Complete snapshots replace rows; stale rows
  are not purged on a timer.
- [ ] **AI tagging, embeddings, and hybrid search (R11).** No provider is
  configured; keyword search and manual tags are delivered.
- [ ] **Rate limiting on sync/share (R13.9).** Sign-in and pairing are limited
  (see the 2026-11-22 follow-up and S12); the rest is a reverse-proxy concern in
  `docs/security.md`.
- [ ] **Structured logs and diagnostics (R14.7, R14.8).** Request logs carry
  method, path, duration and request ID, not route template, status or device;
  there is no diagnostic status endpoint.
- [ ] **CSP for the app (R13.6).** Only cached cover and icon responses carry a
  CSP.
- [ ] **Backup/restore automation (R14.9).** The SQLite file and Docker volume
  are the backup unit; no scheduler ships.
- [ ] **Native iOS/Safari extension (R12.9).** Bookmarklet/Shortcut are the
  supported paths.
- [ ] **Multi-tenant accounts, public sharing, teams.** Out of scope.

## Verification commands

```bash
make test
make typecheck
make build

# Individual gates
cd server && go test ./... && go vet ./...
cd web && bun run test && bun run build
cd extension && bun run test && bun run typecheck \
  && bun run build:chrome && bun run build:firefox
```

Browser evidence for 2026-11-22 (local one-off scripts, not in the repository;
the reproducible checks are `scripts/e2e-*.mjs`, see S11):

- Web Playwright: 21/21 pass, no unexpected console errors.
- Extension Playwright: 17/17 pass with the real MV3 service worker.
- `typescript` typecheck and production builds pass for web and both extension
  targets.

## Requirement coverage map

| Area | Delivered | Deferred |
|---|---|---|
| Server/first run (R1) | Single binary, config, SQLite, health, seed | — |
| Auth/pairing (R2) | Login, session, CSRF, login and pairing throttling, hashed keys, revoke | — |
| Curated data (R3) | Folders (nested, managed in the dashboard), bookmarks, edit/delete, tags, search, dedupe | — |
| Sync (R4, R17) | Change feed, idempotent batches, nested folders, order, moves, deletions, chosen sync folder, failsafe, strategies, notify-only, preview, log, backoff | Cursor ack to server |
| Deletion/conflict (R5, R17) | Tombstones (90 days), edit beats delete, Recently deleted + restore | — |
| History (R6) | Ingest, dedupe, read-only UI, promote, retention setting (1 to 365 days, confirmed before deleting) with a daily purge, device and time filters | — |
| Tabs (R7) | Snapshot replace, private filter, promote | TTL purge, pinned/window detail |
| Promote (R8) | History/tab → Stash, idempotent | — |
| Dashboard (R9) | Overview, bookmarks, history, tabs, devices, search, settings, import and export (R19) | Delete all data |
| PWA/share (R10) | Manifest, GET share target, dedupe, offline page, bookmarklet, iOS | Offline replay |
| AI (R11) | — | All |
| Browsers (R12) | Chrome/Firefox builds, PWA-only Android, Safari/iOS fallbacks | iOS extension |
| Security (R13) | Token/cookie/CSRF, login and pairing throttling, hashed keys, origins, validation | Rate limiting on sync/share, app CSP, encryption at rest |
| Reliability (R14) | Tests, builds, request IDs, WAL, health | Backups, perf budget |
| Geist (R15) | Tokens, themes, responsive, a11y, stitched seam | Full manual SR audit |
| Import and export (R19) | 13 importers with detection, preview, one-transaction apply, undo; HTML, CSV and JSON export with round trip; web, PWA and extension | Wallabag, Omnivore ZIP, OPML, Safari Reading List (layouts not verified) |
| Kiro/submission (R16) | Spec, steering, hooks, seed, README (with disclosures), CI; Devpost text drafted locally | Public video, public remote |

## Kiro task protocol

1. Update requirements and design before changing behavior.
2. Check a task only when its command passes and evidence is in the repository.
3. Add the verification command to the task when a new failure mode is found.
4. Keep deferred requirements visible; do not delete them to make the plan look
   complete.
5. Update the traceability table when a requirement moves between delivered and
   deferred.

## 2026-11-22 follow-up

- [x] **Library views**: table, list, card, grid with column slider; sort; bulk delete; edit dialog.
- [x] **Metadata**: tokenizer parser, bot-check detection, cover/icon cache served same-origin, startup backfill.
- [x] **Auth**: owner email and password replace the bootstrap token.
- [x] **Login throttling** (R2.3): per-client and per-email failure limits, `429` with `Retry-After`, proxy-aware client address.
- [x] **Row menu and confirmation**: one "⋯" menu per row in every view, confirm before delete and bulk delete, bulk select in every view.
- [x] **Gestures**: swipe right to edit / left to delete (via confirmation) on phone list rows; pull to refresh.
- [x] **Mobile shell**: bottom tab bar, safe areas, bottom sheets, action sheet, FAB, offline banner, install button, manifest shortcuts and screenshots.

## Mobile (iOS grammar)

- [x] **Foundation**: per-screen nav bar, no top bar on mobile, iOS tab bar, `/more`, inset list, segmented control, action menu trigger, draggable sheets, `useTransientBack`, `haptic`.
- [x] **Library**: View menu, Select mode with bottom toolbar, default list layout.
- [x] **History and Tabs**: inset lists, swipe right to Promote.
- [x] **Home and Search**: compact stats, See All lists, Cancel button, recent searches.
- [x] **Settings and Devices**: inset settings with subpages, device rows with swipe to revoke.
- [x] **Integration**: `SwipeRow` label and direction props replace CSS workarounds.
- [ ] Real-device check on an iPhone and an Android phone.

- [x] Fluid iOS-glass mobile PWA (theme, glass pages, spring motion, push/pop
  transitions, ambient backdrop). Plan kept locally in `docs/plans/` (git-ignored).
- [ ] Verify on a real phone: transitions, scroll-driven titles, glass blur.

## 2026-11-23: full two-way bookmark sync (R17)

Order matters; each task is checked only when code and verification exist.

- [x] **S1** Steering, spec and README updated for the owner decisions (R17).
- [x] **S2** Server folder CRUD (R17.1). `server/internal/store/folders.go`, `api/folders.go`, tests in `api/folders_test.go`.
- [x] **S3** Web folder management UI (R17.1). `FoldersDialog`, `lib/folderTree.ts`, browser check `scripts/e2e-folders.mjs` (15 checks).
- [x] **S4** Tombstones, `GET /sync/changes`, Recently deleted and restore (R17.2, R17.3, R17.7). `store/changes.go`, `api/changes.go`, `RecentlyDeletedDialog`, tests in `api/changes_test.go`, browser check `scripts/e2e-deleted.mjs`.
- [x] **S5** `POST /sync/ops` idempotent batch, `baseVersion` conflicts, deletion guard (R17.4–R17.6). `store/ops.go`, `api/ops.go`, tests in `api/ops_test.go`. Also fixed `NormalizeURL` so `https://x.com` equals `https://x.com/`.
- [x] **S6** Extension sync engine without deletes (R17.9, R17.11). `extension/src/lib/sync/` (forest, scan, merge, plan, engine, browserTree guard, OwnWrites). 64 unit tests incl. seeded two-browser + dashboard convergence (80 seeds × 8 rounds by default; 800 × 14 checked once) and fault injection; `scripts/e2e-extension-sync.mjs` 18/18 with two real Chrome MV3 profiles.
- [x] **S7** Deletion propagation, failsafe, resume (R17.10, R17.12). Engine `FailsafeError` (max(5, 20%) of synced items, deletes or additions; skipped on a first run and an approved run; a run resuming an interrupted one within 30 minutes may do what that run was cleared for, anything more is reviewed; the vault guard becomes the same review). Popup "Needs review" with Apply once / Cancel, badge `?`; Cancel pauses automatic bookmark sync until Sync now. 74 extension tests incl. fault injection at every batch and browser write; `scripts/e2e-extension-sync.mjs` 35/35. Data migration `2026-11-23-renormalize-urls` (runs once, keeps colliding rows).
- [x] **S8** Root picker and boundary guard (R17.8). `src/lib/rootPicker.ts` (top-level node never offered, warnings for browser folders and for a folder that contains the current one), Options "Sync folder" with an inline confirmation (name, counts, what happens), `choose-root`/`reset-root` messages; a chosen folder that disappears is an error, not a reason to create another. Every local write goes through `BrowserLocalTree`, which walks up to the root before writing. Switching folders is a first run: merge by URL, no deletions; the old folder is left as is. E2E 41/41. Found and fixed: a bookmark placed straight into the root moved into Stash only on the second run.
- [x] **S9** Strategies, push/pull once, notify-only, preview, device heartbeat (R17.13–R17.15). One-way strategies reuse the three-way merge with the losing side as base; a first run is always a merge without deletions. `planOnly` returns pending counts and a preview (titles stay in the browser). Options "Sync direction" + "Only tell me about changes"; popup Preview, Push once, Pull once (inline confirmation), count badge. `POST /api/sync/status` (counts only) shown on Devices. 87 extension tests, 187 web tests; E2E 52/52.
- [x] **S10** Ignored-items report, sync log, backoff (R17.16, R17.17). `src/lib/syncLog.ts` (1000-entry ring buffer of counts and error kinds; a test runs real syncs with secret titles and URLs and asserts none reach an entry), reasons shown in popup and Options; `src/lib/schedule.ts` (1 min doubling to 1 h, reset on success; Sync now and a returning connection skip the wait). 95 extension tests; E2E 61/61.
- [x] **S11** End-to-end verification and docs. Gates on 2026-11-23: `go vet` + `go test ./...` (124 tests; 132 after S12), web 187/187 + build, extension 96/96 + Chrome and Firefox builds, token audit, convergence 400 seeds × 12 rounds, Playwright `e2e-extension-sync` 61/61, `e2e-folders` 15/15, `e2e-deleted` 8/8. README, SUBMISSION (Floccus disclosure), `docs/architecture.md`, `docs/api.md`, `docs/browser-matrix.md` (Firefox sync not run: manual checklist), `docs/demo.md` updated.
- [x] **S12** Fixes found by the documentation audit (2026-11-23). Cached cover
  and icon files are removed on every delete path: sync `deleteBookmark`,
  cascading folder delete, and the retention purge (which also clears files left
  by older versions). `POST /api/devices/pair` is throttled: 5 wrong or expired
  codes per client address, 20 in total, per 15 minutes (`auth.PairingLimiter`).
  Tests in `server/internal/api/cleanup_test.go`, shown to fail without the
  fixes; Go 132 tests; E2E 61/61, 15/15, 8/8.
- [x] **S13** Repository trimmed to what the rules require (owner decision
  2026-11-23): `SUBMISSION.md`, `docs/video-script.md`, `docs/plans/` and
  development screenshots not referenced by any document (`docs/screenshots/dev/`)
  are git-ignored and kept locally. Third-party disclosures moved to the README.

## Quick capture (R18, 2026-11-24)

- [x] **Q1** Spec, steering and browser matrix first.
- [x] **Q2** `saveLink` with typed results (R18.3).
- [x] **Q3** Toast, shortcut and fallback (R18.2, R18.4).
- [x] **Q4** Folder tree cache and pure tree functions (R18.9).
- [x] **Q5** Right-click menu (R18.1).
- [x] **Q6** Picker window and new folder (R18.1).
- [x] **Q7** Popup quick save and already-saved (R18.5).
- [x] **Q8** Omnibox (R18.6).
- [x] **Q9** Save all tabs (R18.7).
- [x] **Q10** Promote from popup (R18.8).
- [x] **Q11** Edge build, docs, verification (R18.11). 2026-11-24: Go vet and tests, web 298/298, extension 225/225, token audit, Chrome/Firefox/Edge builds, `e2e-extension-capture` 86/86 and `e2e-extension-sync` 61/61. Firefox and Edge were not run in a browser.

## Tags when saving, and on Home (R3.11, R3.12, 2026-11-25)

- [x] **T1** Spec first.
- [x] **T2** `POST /api/bookmarks` takes `tags` (merged into an existing bookmark), `GET /api/tags`, `?tag=` on the list. Go tests in `server/internal/api/tags_test.go`.
- [x] **T3** `TagInput` (taken out of the Edit dialog) in the Add bookmark dialog, with the vault's tags as suggestions.
- [x] **T4** Home's Tags row (`TagChips`) and the `#tag` list in Library, with a clear button on the web.
- [x] **T5** Verification: Go vet and tests, web 477/477, typecheck, build, token audit; 390px browser run on a copy of the owner's vault.

## Import and export (R19, 2026-11-28)

- [x] **I1** Verify the formats against their own documentation and write R19, the design addendum and these tasks.
- [x] **I2** `transfer` package: `Tree`, `Plan`, detection, `netscape-html`, `xbel`, fixtures and tests (R19.1, R19.5 to R19.6, R19.12).
- [x] **I3** JSON parsers: `firefox-json`, `chrome-json`, `linkwarden-json`, `karakeep-json`, `pinboard-json`, `omnivore-json`.
- [x] **I4** CSV and text parsers: `pocket-csv`, `raindrop-csv`, `generic-csv`, `url-list`.
- [x] **I5** Store: `imports` table, `import_id` columns, `ApplyImport`, `UndoImport`, change-feed rows (R19.7, R19.8).
- [x] **I6** API: preview, import, undo, with limits, auth and request-log counts (R19.2, R19.12, R19.14, R19.15).
- [x] **I7** Export writers, `GET /api/export` and round-trip tests (R19.9 to R19.11).
- [x] **I8** Web and PWA: Settings Import and Export, desktop and phone styles (R19.16, R19.17).
- [x] **I9** Extension: Options and popup Sync tab (R19.16).
- [x] **I10** Steering (`structure.md` ownership row for `transfer`), README, `docs/browser-matrix.md`, full verification gates. 2026-11-28: `go vet` and 195 Go tests, web 514/514, extension 238/238, token audit, Chrome/Firefox/Edge builds, `e2e-import-export` 41/41 and `e2e-extension-import` 15/15. Firefox and Edge were not run in a browser; no real exports were available for the fixtures.

## Stash, and Home tags (2026-11-28)

- [x] **N1** The default save folder is called Stash everywhere (owner decision): the web, the installed app, the extension (right-click menu, shortcut command `save-to-stash`, popup, picker, sync), the API (`systemKind: "stash"`, `?folder=stash`), the seed, the manifest shortcut, the docs, the spec and the steering.
- [x] **N2** Migration `2026-11-28-rename-default-folder`: an older database's default folder keeps its ID and gets the new kind and name, a custom top-level folder already called Stash steps aside as `Stash (2)`, and both changes go to the change feed so paired browsers rename it through sync. Test: `TestMigrationRenamesTheOldDefaultFolder`.
- [x] **N3** Home's Tags shows every tag, wrapped onto as many rows as needed, with the chips' size unchanged and 8px between them both across and down (`TagChips`).
- Checked: Go, web and extension tests, token audit, three builds, `e2e-import-export` 41/41, `e2e-extension-import` 15/15, `e2e-extension-sync` 61/61, `e2e-extension-capture` 86/86 (its Tags selector was made exact: the popup also has a list labelled "Your tags"), and a 390px and 1280px browser run that finds no page showing the old name.

## History retention (R6.6, R6.7, 2026-11-28)

- [x] **H1** `GET /api/history?limit=` returns `total`; a limit above 2000 gives 2000 instead of falling back to 100 (it did for anything above 500). The History list and Search load the newest 500.
- [x] **H2** The owner's retention in days (`owners.history_retention_days`, 0 = the server's setting), `GET`/`PATCH /api/settings`, `409 confirm_required` before a change deletes visits, ingest refusing visits older than it, and the daily purge (`Store.PurgeHistory`). Tests in `store/history_retention_test.go`, `api/settings_test.go`, `api/history_test.go`.
- [x] **H3** Settings: History with 1, 7, 30 and 90 days (web section and phone group), the confirmation dialog, and a note under the History list ("Visits are kept for 30 days", and "Showing the latest 500 of 688" when the list is shorter than the vault). Tests: `HistoryRetention.test.tsx`, `historyRetention.test.ts`, `historyNote.test.ts`.
- Checked: `scripts/e2e-history-retention.mjs` 24/24 at 390px and 1280px.

## Dashboard clarity (R20, 2026-11-29)

- [x] **D1** `bookmarked` on history, tabs and recent history (`store`, `model`); Keep shows Kept from the vault, per-row busy state, "Already in Stash." Test: `TestHistoryAndTabsReportWhatIsAlreadyBookmarked`.
- [x] **D2** Real sync line: top bar, sidebar, Home, and the Devices wording. Tests: `syncStatus.test.ts`, `format.test.ts`.
- [x] **D3** First-paint skeleton in `index.html`, `AppShellSkeleton`, `ErrorBoundary`.
- [x] **D4** "All bookmarks" is the vault total; empty folders hidden (`folderTree.test.ts`).
- [x] **D5** Chip rows fade the hidden side (`useOverflowEdges`); the page clears the tab bar fade; the large and the bar title no longer show together; More fills the screen.
- [x] **D6** Web History by day, Tags column hidden when empty, host-coloured fallback icons.
- [x] **D7** `?` shortcut list, Settings waits for its value, deletes close at once, fitted covers.
- [x] **D8** Delete forever and Empty trash (`TestPurgeDeletedBookmarks`, `TestPurgeDeletedNeedsCSRFAndASession`, `scripts/e2e-deleted.mjs`).
- [x] **D9** Keep is a quiet grey capsule with a bookmark-plus icon; toasts on the phone are a centred capsule.
- [x] **D10** README, steering, API doc and the verification gates below.
- [x] **D11** Save and Save and open in the Share target, Add bookmark and the extension popup (R20.11). Tests: `ShareTargetPage.test.tsx`, `AddBookmarkDialog.test.tsx`, `libraryUrl.test.ts`, `scripts/e2e-extension-capture.mjs` 92/92.

## Motion (R21, 2026-11-29)

- [x] **MO1** Motion scale in the tokens and `MOTION` in `lib/motion.ts` (`motion.test.ts`).
- [x] **MO2** Web route enter, row stagger on both layouts, skeleton hand-off, boot shell fade (`lib/pageEnter.ts`, `lib/rowAppear.ts`, `lib/bootFade.ts`).
- [x] **MO3** List glide, enter and exit for Library, History and Open tabs (`lib/listMotion.ts`, `listMotion.test.ts`); the Library keeps its rows while a new query loads.
- [x] **MO4** Card hover lift, button press, cover fade-in, dialog entrance, theme cross-fade (`lib/themeFade.ts`), scroll reveal (`lib/scrollReveal.ts`, `scrollReveal.test.ts`).
- [x] **MO5** `StatusButton` spins only while pending (`StatusButton.test.tsx`); History table scroll at 4x CPU from ~57ms to 0.1ms of style a frame.
- [x] **MO6** `scripts/e2e-motion.mjs` (26 checks at first, 33 after MO7 and MO8); the visual baseline runs with reduced motion.
- [x] **MO7** One sliding highlight on every single-choice control: browser and scope chips, `SegmentedControl` (theme, history retention) on web and phone, the web theme choice, extension Sync direction (R21.8). Tests: `SegmentedControl.styles.test.ts`, `scripts/e2e-motion.mjs`, `scripts/e2e-extension-sync.mjs`.
- [x] **MO8** Rows reveal one by one after a chip press and on a phone tab switch (R21.9). Tests: `listMotion.test.ts`, `scripts/e2e-motion.mjs` 33/33.
- Not done: a search field that expands on focus; WebKit and a real phone; screen recordings (skipped at the owner's request).

## Public demo login (R16.11, 2026-12-04)

- [x] **DL1** `ASTRALSYNC_DEMO_LOGIN` and `ASTRALSYNC_DEMO_RESET_MINUTES` in config; `GET /api/auth/demo` answers only when on, `me.demo` follows it, a startup warning, the password never logged (`TestDemoLoginIsHiddenByDefault`, `TestDemoLoginShowsTheOwnerAccountWhenOn`).
- [x] **DL2** Sign-in page: a Demo account panel with email, password, the reset note and **Use demo account** (`LoginPage.test.tsx`).
- [x] **DL3** `docker-compose.demo.yml` with its own container, volume and `.env.demo`; an hourly cron reset on the host; README and `docs/api.md`.
