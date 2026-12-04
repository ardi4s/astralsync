# Requirements Document — AstralSync

## Introduction

AstralSync is a self-hosted, open-source **cross-browser bookmark, history, and open-tabs vault**. It stitches three normally separate surfaces into one system:

1. A **Go + SQLite server** that owns identity, sync state, retention, search, and AI enrichment.
2. A **WXT browser extension (TypeScript, Manifest V3)** that performs two-way bookmark sync and pushes history/open tabs from Chrome, Edge, Brave, and Firefox.
3. A **React 19 + Vite PWA dashboard** for cross-device search, curation, device management, Android share capture, and keyword discovery (AI-assisted discovery is optional).

The project is submitted to **Kiroween 2026** in the **Frankenstein** category. The specification is also the primary evidence of spec-driven development with Kiro; the repository must keep `.kiro/` at its root and must not ignore it.

This document defines **what** the system must do. Implementation choices are in `design.md`; execution order is in `tasks.md`.

Acceptance criteria use EARS-style phrasing (`WHEN`, `IF`, `WHILE`, `THE SYSTEM SHALL`). Requirement IDs such as `R4.2` are stable and are referenced by the design and tasks. A criterion is considered satisfied only when it is testable and has a corresponding verification path.

> **Delivered state (updated 2026-11-23).** The Kiroween submission implements
> the subset recorded in `tasks.md`: first-run server, owner session and CSRF,
> login and pairing throttling, device pairing, curated bookmarks with folder management,
> full two-way bookmark sync within a chosen folder (R17, which covers the
> delta and tombstone parts of R4 and R5 with the deviations recorded in
> `tasks.md`), Recently deleted, opt-in history/tabs, Promote, the PWA share
> target, bookmarklet/iOS fallbacks, and the Geist dashboard. Still deferred:
> a durable offline operation queue and cursor acknowledgement (R4.9, R4.10),
> tab retention purge (R7.3), offline share replay
> (R10.5), AI (R11), rate limiting beyond sign-in and pairing (R13.9), a CSP for the app
> (R13.6), export/delete (R13.11), structured logs and diagnostics (R14.7,
> R14.8), and backup automation (R14.9). This note
> keeps the target contract from being mistaken for shipped behaviour.

## Hackathon Context and Constraints

- **Event:** Kiroween 2026 (Devpost), category **Frankenstein**.
- **Submission window:** October 30, 2026 through **December 4, 2026, 2:00 pm Pacific Time**. No extensions.
- **Required artifacts:** working project, public GitHub repository with an OSI-approved license, public demonstration video under 3 minutes, English submission text, testing access, and a write-up of how Kiro was used.
- **Kiro evidence:** the repository must contain `.kiro/` at the root (specs, steering, hooks) and must not add it to `.gitignore`.
- **Original work:** all project code is created during the submission period. Third-party libraries and services are disclosed.
- **Demo reality:** judges may test only a hosted demo or watch the video. The demo must not depend on unavailable browser features.
- **Timebox:** the implementation plan is 10 days, with a final submission buffer.

## Glossary

| Term | Meaning |
|---|---|
| **Owner** | The single human operator of a AstralSync instance. |
| **Device** | A browser profile or installed PWA with its own device identity and API key. |
| **Curated data** | Bookmarks, folders, and tags. Two-way synced and durable. |
| **Ephemeral data** | History events and active tabs. Push-only, timestamped, searchable, and subject to retention/TTL. |
| **Promote** | An explicit, idempotent action that turns a history event or active tab into a curated bookmark. |
| **Stash** | The canonical folder where promoted/shared bookmarks first land. |
| **Change log** | The ordered server-side sequence of curated mutations used for delta sync. |
| **Cursor** | The last change-log sequence number successfully applied by a device. |
| **Tombstone** | A soft-deleted record retained long enough for all devices to observe the deletion. |
| **Pairing code** | A short-lived, one-time code used to bind a browser extension to the server. |
| **Semantic search** | Vector-similarity search over bookmark/history metadata, with keyword fallback. |
| **AI tag** | A tag suggested by the configured AI provider; distinct from manual tags. |
| **Capability detection** | Runtime probing of browser APIs so unsupported features degrade explicitly. |

## Actors

- **Owner (self-hoster):** installs the server, logs into the dashboard, manages devices and settings.
- **Desktop browser user:** uses Chrome, Edge, Brave, or Firefox with the extension.
- **Firefox Android user:** uses the extension where APIs permit.
- **Chrome Android user:** captures URLs through the PWA Share Target; does not run the extension.
- **Judge/tester:** needs a working demo, clear credentials, and deterministic seeded data.
- **AI provider (optional):** receives only the metadata explicitly permitted by the AI consent setting.

## Assumptions

- The MVP is **single-operator**: one owner, one data set, many devices. Multi-tenant organizations are out of scope.
- The owner controls the server and reverse proxy; TLS is terminated in front of the Go process.
- The server can read stored bookmark/history metadata. **End-to-end encryption is not provided in the MVP.**
- A normal deployment has 1–5 devices, up to 10,000 bookmarks, and up to 100,000 history events in the retention window.
- “Real-time” means **near-real-time**: browser events are pushed immediately when online, while cross-device propagation is guaranteed within 60 seconds. Sub-second delivery is not promised.
- Chrome Android does not support browser extensions. Its supported capture path is the PWA Web Share Target.
- Firefox Android extension APIs are a subset of desktop APIs. Features must be capability-gated, not assumed.
- The AI provider is optional. Without one, keyword search and manual tagging remain fully functional.
- Only `http:` and `https:` URLs are treated as user-facing web content. Browser-internal, `javascript:`, `data:`, and `file:` URLs are skipped.
- The dashboard and submission materials are written in English. Indonesian may be used in team communication, but the public submission must satisfy the English-language rule.
- The project is newly created for Kiroween 2026 and uses standard open-source libraries.

## Out of Scope

- Multi-user accounts, sharing, teams, roles, and per-folder permissions.
- End-to-end encryption, zero-knowledge storage, or client-only search.
- Native iOS/Android applications.
- Safari and iOS browser extensions.
- Indexing or storing full page content, page screenshots, form data, cookies, or passwords.
- Reading Chrome Android bookmarks or open tabs.
- A chatbot, RAG question answering, or automatic bookmark summarization.
- Conflict-resolution UI with field-level merge or manual diff.
- Real-time collaborative editing or presence.
- Browser bookmark file import/export beyond the native APIs.
- Guaranteed delivery of history/tabs while the browser is closed.
- Legal, compliance, or backup guarantees beyond the documented self-hosted setup.

## Requirement 1 — Self-Hosted Deployment and First Run (R1)

**User Story:** As a self-hoster, I want one Docker-ready server that initializes cleanly and serves both API and dashboard, so that I can run AstralSync on my own machine without a complex stack.

### Acceptance Criteria

1. **R1.1** WHEN the operator starts the container with valid configuration, THE SYSTEM SHALL serve the HTTP API and the embedded web dashboard on the configured address within 10 seconds on a warm host.
2. **R1.2** WHEN the database file does not exist, THE SYSTEM SHALL create it, apply all embedded migrations, and start without manual SQL steps.
3. **R1.3** WHEN the database already exists, THE SYSTEM SHALL apply only pending migrations and SHALL preserve existing data.
4. **R1.4** THE SYSTEM SHALL expose unauthenticated `GET /healthz` and `GET /readyz` endpoints that report process and database readiness.
5. **R1.5** IF required configuration is missing or invalid, THEN THE SYSTEM SHALL fail fast, exit non-zero, and log an actionable message without printing secrets.
6. **R1.6** THE SYSTEM SHALL run as a non-root user in the provided Docker image and SHALL persist SQLite data in a documented volume.
7. **R1.7** WHEN the dashboard build is embedded at compile time, THE SYSTEM SHALL serve it from `/` and serve API routes under `/v1` from the same origin.
8. **R1.8** THE SYSTEM SHALL provide an English README with a one-command local demo, environment reference, backup/restore steps, and upgrade notes.

## Requirement 2 — Owner Authentication and Device Pairing (R2)

**User Story:** As the owner, I want a simple but safe login and a one-time pairing flow, so that only my browsers can read or mutate my vault.

### Acceptance Criteria

1. **R2.1** WHEN the server starts, THE SYSTEM SHALL require an owner email and a password of at least 8 characters supplied through configuration, SHALL store only a bcrypt hash of the password, and SHALL NOT ship a default credential.
2. **R2.2** WHEN the owner submits the correct email and password to the web login endpoint, THE SYSTEM SHALL create a server-side web session and set an `HttpOnly`, `Secure` (when HTTPS), `SameSite=Lax` cookie.
3. **R2.3** WHEN the owner submits an incorrect email or password, THE SYSTEM SHALL return `401` without saying which of the two was wrong, and SHALL return `429` with `Retry-After` once a client address has failed 5 times, or an email 20 times, within 15 minutes.
4. **R2.4** WHEN a web session expires or is revoked, THE SYSTEM SHALL reject subsequent authenticated requests with `401` and require login.
5. **R2.5** WHEN the owner requests a device pairing code, THE SYSTEM SHALL generate a one-time code with a maximum 10-minute lifetime and display it only to the authenticated owner.
6. **R2.6** WHEN an extension exchanges a valid unused pairing code with its name, browser, platform, and capability set, THE SYSTEM SHALL create a device and return a new device API key exactly once.
7. **R2.7** THE SYSTEM SHALL store only a strong hash and display prefix of each device API key; it SHALL NOT store or log the plaintext key.
8. **R2.8** WHEN a request presents a valid device key, THE SYSTEM SHALL authorize only the scoped device operations and SHALL update the device's `last_seen_at`.
9. **R2.9** WHEN the owner revokes a device, THE SYSTEM SHALL invalidate its key immediately and SHALL reject subsequent sync requests from that device.
10. **R2.10** THE SYSTEM SHALL list devices with name, browser, platform, capability summary, creation time, and last-seen time.

## Requirement 3 — Curated Bookmark and Folder Model (R3)

**User Story:** As an owner, I want durable bookmarks with folders, descriptions, favicons, and tags, so that my curated library is richer than raw browser bookmarks but still maps back to them.

### Acceptance Criteria

1. **R3.1** THE SYSTEM SHALL store each bookmark with a stable server ID, title, URL, optional description, optional favicon URL, folder ID, version, created time, and updated time.
2. **R3.2** THE SYSTEM SHALL store folders with a stable server ID, parent folder ID, name, position, system kind, version, and timestamps.
3. **R3.3** THE SYSTEM SHALL support nested folders and SHALL expose canonical roots for the bookmarks bar, other bookmarks, and the Stash.
4. **R3.4** THE SYSTEM SHALL support many-to-many tags per bookmark, with each association marked `manual` or `ai`.
5. **R3.5** THE SYSTEM SHALL preserve the original URL while also storing a normalized URL for deduplication and search.
6. **R3.6** THE SYSTEM SHALL deduplicate bookmark creation by owner and normalized URL; a duplicate SHALL return the existing bookmark with `created:false` rather than creating another row.
7. **R3.7** WHEN the owner creates, edits, moves, tags, or deletes a bookmark through the dashboard, THE SYSTEM SHALL validate input, persist the change, bump its version, and append a curated change-log entry.
8. **R3.8** THE SYSTEM SHALL reject bookmark URLs that are not `http:` or `https:` and SHALL return a field-level validation error.
9. **R3.9** THE SYSTEM SHALL NOT fetch arbitrary user-supplied URLs to obtain favicons; it SHALL use favicon data supplied by the browser or omit it.
10. **R3.10** THE SYSTEM SHALL paginate bookmark listings and support filtering by folder, tag, text, and updated-since time.
11. **R3.11** (2026-11-25) WHEN the owner saves a bookmark from the dashboard's Add bookmark dialog, THE SYSTEM SHALL accept tags with it. A save of an address that is already in the vault SHALL add the new tags and keep the existing ones; the version moves only when a tag was added. At most 50 tags of at most 64 characters each.
12. **R3.12** (2026-11-25) THE SYSTEM SHALL list every tag on a live bookmark with its bookmark count, most used first (`GET /api/tags`), and the phone's Home SHALL show them as a row between Stash and Folders, each opening the bookmarks with that tag (`/bookmarks?tag=`).

## Requirement 4 — Two-Way Bookmark Delta Sync (R4)

**User Story:** As a desktop browser user, I want bookmarks created or changed in the browser, dashboard, or another browser to converge everywhere, so that I can stop maintaining separate bookmark trees.

### Acceptance Criteria

1. **R4.1** WHEN a new device completes pairing, THE SYSTEM SHALL provide a consistent snapshot of live folders, bookmarks, tags, and a cursor, and the extension SHALL reconcile that snapshot with the native bookmark tree.
2. **R4.2** WHEN the user creates, edits, moves, or deletes a bookmark or folder in a supported browser, THE EXTENSION SHALL enqueue an idempotent operation and push it to the server within 5 seconds when online.
3. **R4.3** WHEN the server receives a valid curated mutation, THE SYSTEM SHALL commit the data change and its change-log entry in one transaction.
4. **R4.4** WHEN a device pulls changes after a cursor, THE SYSTEM SHALL return an ordered, gap-free batch with a next cursor and a `has_more` flag.
5. **R4.5** WHEN a sync operation is retried with the same operation ID, THE SYSTEM SHALL apply it at most once and return the original result.
6. **R4.6** THE SYSTEM SHALL maintain a per-device mapping between server bookmark/folder IDs and native browser IDs.
7. **R4.7** WHEN applying a batch, THE EXTENSION SHALL create or update parent folders before their children and SHALL apply deletions after dependent records.
8. **R4.8** WHEN a change originated from the same device, THE EXTENSION SHALL suppress the resulting native event to prevent sync loops.
9. **R4.9** WHEN the extension is offline or the service worker restarts, THE EXTENSION SHALL persist pending operations and replay them in order after reconnection.
10. **R4.10** WHEN a device successfully applies changes, THE EXTENSION SHALL acknowledge the cursor; the server SHALL use acknowledgements for diagnostics, not as the source of truth.
11. **R4.11** THE EXTENSION SHALL display last-sync time, current status, pending-operation count, and the last actionable error.
12. **R4.12** THE SYSTEM SHALL NOT resurrect a bookmark that was deleted on another device solely because the local browser was offline during the deletion.

## Requirement 5 — Deletion, Conflicts, and Recovery (R5)

**User Story:** As an owner, I want predictable deletion and conflict behavior, so that a stale browser cannot silently restore deleted data or corrupt my library.

### Acceptance Criteria

1. **R5.1** WHEN a curated bookmark or folder is deleted, THE SYSTEM SHALL create a tombstone with a deletion timestamp and change-log entry instead of immediately hard-deleting it.
2. **R5.2** THE SYSTEM SHALL retain tombstones for 30 days by default, after which a maintenance job may purge them.
3. **R5.3** WHEN a device pulls a tombstone, THE EXTENSION SHALL delete the mapped native bookmark/folder and remove the device mapping.
4. **R5.4** WHEN two devices update the same record before either observes the other, THE SYSTEM SHALL resolve the conflict at record level using the server's receive order as the authoritative last-writer-wins order.
5. **R5.5** THE SYSTEM SHALL NOT merge individual fields across conflicting writes in the MVP.
6. **R5.6** WHEN a pull cursor is older than the retained tombstone window, THE SYSTEM SHALL return `reset_required` and force the device to perform a fresh snapshot reconciliation.
7. **R5.7** THE SYSTEM SHALL treat server timestamps as authoritative for ordering; client timestamps SHALL be stored as metadata only.
8. **R5.8** WHEN a device reconnects after a deletion, THE EXTENSION SHALL compare the server snapshot/tombstone state before republishing a locally missing record.

## Requirement 6 — History Vault (R6)

**User Story:** As an owner, I want a private, searchable timeline of visits across my browsers, so that I can find something I saw on another device without turning on browser account sync.

### Acceptance Criteria

1. **R6.1** WHEN the user enables history sync in the extension, THE EXTENSION SHALL import a bounded initial window and then push newly visited pages in batches.
2. **R6.2** THE SYSTEM SHALL store history events with URL, title, visited time, device ID, browser, optional favicon, and a normalized URL.
3. **R6.3** THE SYSTEM SHALL NOT store page content, screenshots, form data, cookies, or passwords.
4. **R6.4** WHEN the same history event is pushed more than once, THE SYSTEM SHALL deduplicate it by device, normalized URL, and visited timestamp.
5. **R6.5** WHEN the owner searches or filters history, THE SYSTEM SHALL support text, device, date range, and pagination.
6. **R6.6** THE SYSTEM SHALL default history retention to 30 days and allow configuration from 1 to 365 days. The owner chooses in Settings (1, 7, 30 or 90 days); until then `ASTRALSYNC_HISTORY_RETENTION_DAYS` applies. A visit older than the retention SHALL be refused on ingest.
7. **R6.7** THE SYSTEM SHALL purge expired history events on a scheduled maintenance run and expose the retention setting in the dashboard. Shortening the retention SHALL delete the visits outside it at once, but only after the owner confirms the number of visits at stake (`409 confirm_required`); lengthening it deletes nothing.
8. **R6.8** THE SYSTEM SHALL treat history as read-only in the dashboard; the only mutation path is Promote to Bookmark.
9. **R6.9** THE EXTENSION SHALL NOT collect private/incognito browsing data and SHALL make history collection opt-in.
10. **R6.10** IF history ingestion fails, THEN THE SYSTEM SHALL keep bookmark sync operational and surface a non-blocking error to the device.

## Requirement 7 — Active Tabs Vault (R7)

**User Story:** As an owner, I want to see open tabs from my other devices, so that I can continue work or promote an important tab into my permanent bookmarks.

### Acceptance Criteria

1. **R7.1** WHILE a supported browser is running and tab sync is enabled, THE EXTENSION SHALL send a full tab snapshot on a 30-second heartbeat and on relevant tab events.
2. **R7.2** THE SYSTEM SHALL store only `http:`/`https:` tabs with device ID, native tab ID, window ID, URL, title, active flag, pinned flag, last-seen time, and expiry time.
3. **R7.3** THE SYSTEM SHALL expire tabs that have not been seen for 2 minutes and SHALL remove them from the default tab view.
4. **R7.4** WHEN a tab closes or is removed from a complete snapshot, THE SYSTEM SHALL remove it from the active set for that device.
5. **R7.5** WHEN the owner views tabs, THE SYSTEM SHALL group them by device and indicate the last-seen time.
6. **R7.6** THE SYSTEM SHALL treat active tabs as read-only; the only mutation path is Promote to Bookmark.
7. **R7.7** THE EXTENSION SHALL NOT collect private/incognito windows.
8. **R7.8** WHEN the browser closes or stops heartbeating, THE SYSTEM SHALL hide its tabs within the TTL without requiring an explicit close event.
9. **R7.9** IF a browser lacks the required tabs API, THEN THE EXTENSION SHALL disable tab sync, explain why, and continue other enabled features.

## Requirement 8 — Promote to Bookmark (R8)

**User Story:** As an owner, I want to turn a history entry or open tab from any device into a permanent bookmark with one click, so that important cross-device context becomes part of my curated library.

### Acceptance Criteria

1. **R8.1** WHEN the owner views a history event or active tab in the dashboard, THE SYSTEM SHALL present a **Promote to Bookmark** action.
2. **R8.2** WHEN the owner promotes a valid source, THE SYSTEM SHALL create a curated bookmark in the Stash folder in a single transaction.
3. **R8.3** THE SYSTEM SHALL record promotion provenance with source type, source ID, resulting bookmark ID, and creation time.
4. **R8.4** WHEN the same source is promoted again, THE SYSTEM SHALL return the existing bookmark and SHALL NOT create a duplicate.
5. **R8.5** WHEN the normalized URL already exists in the Stash or library, THE SYSTEM SHALL return the existing bookmark with `created=false` and SHALL mark the source as promoted.
6. **R8.6** WHEN a promotion succeeds, THE SYSTEM SHALL append a curated change-log entry so paired browsers create the bookmark within 60 seconds.
7. **R8.7** THE SYSTEM SHALL keep the original history/tab record unchanged and read-only after promotion.
8. **R8.8** IF the source no longer exists because it expired, THEN THE SYSTEM SHALL return `410 Gone` and SHALL NOT create an untracked bookmark.
9. **R8.9** WHEN AI tagging is enabled, THE SYSTEM SHALL enqueue tagging after the bookmark commit; AI failure SHALL NOT roll back or block the promotion.
10. **R8.10** WHEN the promotion response is rendered, THE SYSTEM SHALL show whether a new bookmark was created or an existing one was returned.

## Requirement 9 — Web Dashboard (R9)

**User Story:** As an owner, I want a fast, coherent dashboard for bookmarks, history, tabs, devices, and search, so that I can manage my cross-browser memory from one place.

### Acceptance Criteria

1. **R9.1** WHEN the owner logs in, THE SYSTEM SHALL show an overview with bookmark, history, active-tab, and device counts, plus recent activity.
2. **R9.2** THE SYSTEM SHALL provide bookmark browsing, creation, editing, moving, tagging, and deletion.
3. **R9.3** THE SYSTEM SHALL provide a read-only history timeline with filters and Promote actions.
4. **R9.4** THE SYSTEM SHALL provide active tabs grouped by device with Promote actions.
5. **R9.5** THE SYSTEM SHALL provide device management with pairing, capability summary, last-seen time, and revoke.
6. **R9.6** THE SYSTEM SHALL provide keyword search across bookmarks and history; semantic search SHALL be available when enabled.
7. **R9.7** WHEN a search or filter returns no results, THE SYSTEM SHALL show a clear empty state with a recovery action.
8. **R9.8** THE SYSTEM SHALL provide loading, error, and retry states for every data view.
9. **R9.9** THE SYSTEM SHALL be usable at viewport widths from 360px upward and SHALL support keyboard navigation.
10. **R9.10** WHEN a web session expires, THE SYSTEM SHALL redirect to login without losing the user's current route where safe.

## Requirement 10 — PWA and Android Share Target (R10)

**User Story:** As a Chrome Android user, I want to share a URL into AstralSync and have it appear as a bookmark on my desktop browsers, so that mobile capture does not require a mobile extension.

### Acceptance Criteria

1. **R10.1** THE SYSTEM SHALL serve a valid web app manifest with name, icons, theme color, start URL, display mode, and Share Target registration.
2. **R10.2** WHEN the PWA is installed on Android, THE SYSTEM SHALL appear in the Android share sheet for URLs.
3. **R10.3** WHEN a share is submitted while authenticated, THE SYSTEM SHALL first show the link for review (title, folder, tags) and create nothing until the owner presses Save (amended 2026-11-28; it used to save at once), then create the bookmark in the chosen folder (Stash by default), deduplicate by normalized URL, and then act on the button pressed (amended 2026-11-29): **Save** shows the result for a moment and closes the window the share opened (the result stays where the browser refuses to close it), **Save and open** opens the bookmark's folder in the Library.
4. **R10.4** WHEN the shared URL already exists, THE SYSTEM SHALL show the existing bookmark instead of creating a duplicate.
5. **R10.5** IF the device is offline, THEN THE PWA SHALL queue the share locally and SHALL replay it when connectivity returns.
6. **R10.6** THE PWA SHALL cache the app shell and an offline page so that the share flow remains understandable without a network.
7. **R10.7** THE SYSTEM SHALL reject non-HTTP(S) share payloads and SHALL show a safe error page.
8. **R10.8** THE PWA and API SHALL share an origin in production so that the HttpOnly session cookie is sent with share submissions.
9. **R10.9** IF the session is expired, THEN THE SYSTEM SHALL show a login page with instructions to retry the share after login.
10. **R10.10** THE PWA SHALL remain installable and usable as a read-only dashboard when offline; mutations other than queued shares may fail gracefully.

## Requirement 11 — AI Tagging and Semantic Search (R11)

**User Story:** As an owner, I want automatic tags and natural-language search over my bookmarks and history, so that I can find “that Go article from last night” without remembering the exact title.

### Acceptance Criteria

1. **R11.1** THE SYSTEM SHALL treat AI as optional and SHALL keep keyword search, manual tags, and core sync functional when no provider is configured.
2. **R11.2** WHEN a bookmark is created or promoted, THE SYSTEM SHALL enqueue asynchronous auto-tagging and SHALL NOT block the bookmark response on the AI provider.
3. **R11.3** WHEN auto-tagging succeeds, THE SYSTEM SHALL attach up to five normalized tags marked `ai`, targeting three to five when the provider returns them, SHALL preserve manual tags, and SHALL NOT create duplicate tag names.
4. **R11.4** THE SYSTEM SHALL generate embeddings for bookmarks and history events, keyed by content hash, and SHALL reuse an existing embedding when the content hash is unchanged.
5. **R11.5** WHEN semantic search is enabled, THE SYSTEM SHALL support natural-language queries over bookmarks and history and SHALL return ranked results with matched entity type.
6. **R11.6** WHEN the AI provider is unavailable, THE SYSTEM SHALL fall back to keyword/FTS search and SHALL indicate degraded mode in the UI.
7. **R11.7** THE SYSTEM SHALL send only title, URL, description, and tags to the AI provider; it SHALL NOT send page content, cookies, or history beyond the selected records.
8. **R11.8** THE SYSTEM SHALL require explicit owner consent before enabling AI and SHALL provide a setting to disable AI and delete stored embeddings.
9. **R11.9** THE SYSTEM SHALL enforce a configurable daily AI budget/rate limit and SHALL stop enqueueing new AI jobs when the cap is reached.
10. **R11.10** THE SYSTEM SHALL store AI API keys only on the server and SHALL never expose them to the extension or browser.
11. **R11.11** THE SYSTEM SHALL log AI failures without logging prompts, titles, URLs, or provider response bodies by default.
12. **R11.12** WHEN semantic search returns results, THE SYSTEM SHALL expose a keyword fallback control and SHALL not present AI output as authoritative fact.

## Requirement 12 — Cross-Browser Support and Graceful Degradation (R12)

**User Story:** As an owner with multiple browsers, I want the extension to behave predictably on each platform, so that unsupported APIs do not create silent data loss.

### Acceptance Criteria

1. **R12.1** THE EXTENSION SHALL support Google Chrome desktop with two-way bookmark sync, history push, and tab push.
2. **R12.2** THE EXTENSION SHALL support Microsoft Edge desktop with the same feature set as Chrome.
3. **R12.3** THE EXTENSION SHALL support Brave desktop through the Chromium build with the same feature set as Chrome.
4. **R12.4** THE EXTENSION SHALL support Firefox desktop with two-way bookmark sync, history push, and tab push where the APIs exist.
5. **R12.5** THE EXTENSION SHALL support Firefox Android on a best-effort basis, subject to runtime capability detection.
6. **R12.6** THE SYSTEM SHALL document that Chrome Android is supported only through the PWA Share Target and SHALL NOT claim extension support there.
7. **R12.7** WHEN a required API is missing, THE EXTENSION SHALL disable only the dependent feature, show the reason in the UI, and continue other features.
8. **R12.8** THE EXTENSION SHALL produce separate build artifacts for Chromium and Firefox, including the correct manifest keys and Firefox add-on ID.
9. **R12.9** THE SYSTEM SHALL NOT claim Safari or iOS extension support in the MVP.
10. **R12.10** THE SYSTEM SHALL publish a browser capability matrix in the README and onboarding.

## Requirement 13 — Security, Privacy, and Data Control (R13)

**User Story:** As a self-hoster, I want clear security boundaries and data controls, so that I can trust the vault with sensitive browsing metadata.

### Acceptance Criteria

1. **R13.1** THE SYSTEM SHALL require authentication for every endpoint except health checks, login, and the pairing exchange.
2. **R13.2** THE SYSTEM SHALL require HTTPS in production and SHALL set secure cookie attributes when the public URL is HTTPS.
3. **R13.3** THE SYSTEM SHALL store only a SHA-256 hash and display prefix of each random device API key, never the plaintext key.
4. **R13.4** THE SYSTEM SHALL scope each device key to its device identity while allowing the owner's web session to administer all owner data.
5. **R13.5** THE SYSTEM SHALL validate URL schemes, lengths, and identifiers and SHALL use parameterized SQL for all queries.
6. **R13.6** THE SYSTEM SHALL escape user-controlled output and SHALL set a Content Security Policy that disallows inline scripts except explicitly hashed/nonce-authorized assets.
7. **R13.7** THE SYSTEM SHALL require a CSRF token for cookie-authenticated state-changing requests. The Android share route uses a top-level GET, shows the status, and performs the save with the session cookie plus `X-CSRF-Token`; it is not an unauthenticated form POST exception.
8. **R13.8** THE SYSTEM SHALL restrict CORS to the configured dashboard origin by default.
9. **R13.9** THE SYSTEM SHALL rate-limit authentication, pairing, sync, share, and AI endpoints.
10. **R13.10** THE SYSTEM SHALL redact credentials, cookies, authorization headers, and full URLs from default logs.
11. **R13.11** THE SYSTEM SHALL provide export of bookmarks and history metadata as JSON and deletion of all owner data.
12. **R13.12** THE SYSTEM SHALL disclose in the README that the server can read stored metadata and that E2EE is not provided.
13. **R13.13** THE SYSTEM SHALL record the AI consent state and SHALL stop sending data to the provider when consent is withdrawn.
14. **R13.14** THE SYSTEM SHALL not include secrets, API keys, or personal browsing data in the repository or demo seed.

## Requirement 14 — Reliability, Performance, and Observability (R14)

**User Story:** As an owner, I want the sync to be fast, idempotent, and diagnosable, so that I can trust it during the demo and in daily use.

### Acceptance Criteria

1. **R14.1** WHEN a device pulls up to 500 changes on a local deployment, THE SYSTEM SHALL respond with p95 latency below 300ms excluding network.
2. **R14.2** WHEN the owner runs a keyword search over 100,000 history events, THE SYSTEM SHALL return the first page with p95 latency below 300ms.
3. **R14.3** WHEN semantic search is enabled over 10,000 embeddings, THE SYSTEM SHALL return the first page with p95 latency below 2 seconds excluding provider embedding time.
4. **R14.4** WHEN a browser is online and healthy, THE SYSTEM SHALL propagate a curated change to another paired device within 60 seconds at p95.
5. **R14.5** THE SYSTEM SHALL make sync push and promotion idempotent under retries and duplicate delivery.
6. **R14.6** THE SYSTEM SHALL use SQLite WAL mode, a busy timeout, foreign keys, and graceful shutdown to protect data integrity.
7. **R14.7** THE SYSTEM SHALL emit structured logs with request ID, route template, status, duration, and device ID, without sensitive payloads.
8. **R14.8** THE SYSTEM SHALL expose metrics or a diagnostic status endpoint sufficient to inspect queue depth, last maintenance run, and AI job state.
9. **R14.9** THE SYSTEM SHALL provide a tested backup and restore procedure for the SQLite database.
10. **R14.10** WHEN the process restarts, THE SYSTEM SHALL preserve pending sync state and resume maintenance without duplicating promotions or bookmarks.
11. **R14.11** THE SYSTEM SHALL document resource expectations for a 1–5 device, 10,000-bookmark deployment.

## Requirement 15 — Geist Design System, Accessibility, and Kiroween Identity (R15)

**User Story:** As an owner, I want a calm, precise dashboard built on a documented design system, so that the product feels trustworthy and consistent rather than like a generic admin template.

### Acceptance Criteria

1. **R15.1** THE SYSTEM SHALL use **Vercel Geist** as its single visual system, with light and dark themes defined by the official Geist token names and values, and SHALL NOT introduce a parallel palette, type scale, or radius family.
2. **R15.2** THE SYSTEM SHALL define reusable tokens for the full Geist color scales, semantic color roles, typography roles, 4px spacing scale, radii, elevation, focus rings, motion, and responsive breakpoints.
3. **R15.3** THE SYSTEM SHALL load **Geist Sans** for UI and prose and **Geist Mono** for code, identifiers, timestamps, and tabular figures, and SHALL NOT use a serif or unrelated display face.
4. **R15.4** THE SYSTEM SHALL express the Kiroween **Frankenstein** category only through a restrained stitched-seam motif derived from Geist border tokens (a dashed seam and a small notch), plus plain copy; it SHALL NOT add glows, gradients, blobs, textures, or a separate horror palette.
5. **R15.5** THE SYSTEM SHALL meet WCAG 2.2 AA for text contrast, focus visibility, keyboard operability, target size, and accessible names.
6. **R15.6** THE SYSTEM SHALL honor `prefers-reduced-motion` and SHALL avoid motion that blocks or distracts from tasks.
7. **R15.7** THE SYSTEM SHALL provide consistent loading, empty, error, success, validation, disabled, and selected states across dashboard views.
8. **R15.8** THE SYSTEM SHALL use semantic HTML and accessible form labels, dialogs, menus, tables, and live regions.
9. **R15.9** THE SYSTEM SHALL remain usable at 360px width, at 200% browser zoom, and at ultrawide viewport widths without clipped text or unwanted horizontal scroll.
10. **R15.10** THE SYSTEM SHALL use English UI copy in the MVP, follow Geist voice guidance, and avoid unexplained jargon in destructive or AI-related actions.
11. **R15.11** THE SYSTEM SHALL clearly distinguish manual tags, AI tags, promoted items, and read-only history or tabs through text and shape as well as color.
12. **R15.12** THE SYSTEM SHALL compose screens from shared primitives for buttons, links, inputs, fields, badges, tables, dialogs, menus, toasts, and empty/error/loading states, rather than one-off styled controls.
13. **R15.13** THE SYSTEM SHALL follow the Vercel Web Interface Guidelines for focus order, target sizes, URL-persisted workflow state, optimistic updates with rollback, and browser chrome metadata.
14. **R15.14** THE SYSTEM SHALL not use third-party trademarks, copyrighted music, or unlicensed assets in the UI or demo.

## Requirement 16 — Kiroween Submission and Kiro Evidence (R16)

**User Story:** As the entrant, I want the repository and deliverables to prove effective Kiro use, so that the project passes eligibility and scores well on technological implementation.

### Acceptance Criteria

1. **R16.1** THE REPOSITORY SHALL be public on GitHub and SHALL include an OSI-approved license file visible in the repository About section.
2. **R16.2** THE REPOSITORY SHALL contain `.kiro/` at the root with this spec, steering documents, and at least one useful Kiro hook; `.kiro/` SHALL NOT be gitignored.
3. **R16.3** THE PROJECT SHALL include a README that explains architecture, local setup, demo credentials, testing, browser builds, and deployment.
4. **R16.4** THE PROJECT SHALL provide, in the Devpost submission form (drafted locally in a git-ignored `SUBMISSION.md`; disclosures are in the README), the Frankenstein category rationale, Kiro usage write-up, feature list, limitations, and third-party disclosures.
5. **R16.5** THE PROJECT SHALL provide a hosted demo or one-command local demo with judge-accessible credentials, plus a deterministic demo script and seeded data covering bookmark sync, history/tab capture, Promote, Share Target, and keyword search.
6. **R16.6** THE PROJECT SHALL include a public demonstration video under 3 minutes that shows the working end-to-end flow on the intended devices.
7. **R16.7** THE PROJECT SHALL include automated unit, integration, and browser tests, plus CI that runs the deterministic gates. Sync convergence is tested with a seeded randomized simulation (`extension/src/lib/sync/convergence.test.ts`).
8. **R16.8** THE PROJECT SHALL document how Kiro specs, steering, hooks, and task execution shaped the implementation.
9. **R16.9** THE PROJECT SHALL identify the submission category as **Frankenstein** and SHALL not claim bonus prizes without meeting their separate requirements.
10. **R16.10** THE PROJECT SHALL be newly created during the Kiroween 2026 submission period, SHALL disclose any pre-existing code or third-party work, and SHALL confirm authorization to use any third-party API or SDK.
11. **R16.11** WHEN `ASTRALSYNC_DEMO_LOGIN` is true, THE SYSTEM SHALL show the owner email and password on the sign-in page with a button that fills them in, and SHALL say how often the demo vault is reset when `ASTRALSYNC_DEMO_RESET_MINUTES` is set. It is off by default; with it off, `GET /api/auth/demo` SHALL answer `404` and the page SHALL show nothing. The demo SHALL use its own credentials, container and volume, never a personal vault (owner decision 2026-12-04).

## Requirement Traceability Summary

| Area | Requirements | Primary design sections | Primary task milestones |
|---|---|---|---|
| Server foundation, auth, deployment | R1, R2, R13, R14 | 4, 5, 6, 12, 13 | M0, M1, M7 |
| Curated bookmarks and sync | R3, R4, R5, R17 | 5, 6, 7, 8, Addendum 2026-11-23 | M0, M1, M3, S1–S13 |
| History, tabs, promotion | R6, R7, R8 | 5, 7, 9 | M4 |
| Dashboard, PWA, share | R9, R10, R15 | 8.1–8.7, 9 | M5, M6 |
| AI tagging/search | R11 | 10, 11 | — (deferred in MVP) |
| Compatibility and submission | R12, R16 | 8, 12, 14 | M3, M8 |
| Quick capture | R18 | Addendum 2026-11-24 | Q1–Q11 |
| Import and export | R19 | Addendum 2026-11-28 | I1–I10 |
| Dashboard clarity | R20 | Addendum 2026-11-29 | D1–D10 |

## Open Decisions Deferred to Design

The following are intentionally not fixed in requirements and are resolved in `design.md`:

- Exact sync payload shape, conflict diagnostics, and cursor bootstrap.
- Which embedding provider/model and vector storage layout.
- Exact PWA service-worker caching and offline share replay behavior.
- The canonical mapping among Chromium and Firefox bookmark root folders.
- Whether the dashboard uses polling, SSE, or both for live updates.
- The final component inventory and any Geist component mapping not yet exercised by the first dashboard slice. Visual token values are fixed by the Geist documents and the shared token package.

## Requirement 17 — Full Two-Way Bookmark Sync Within a Chosen Root (R17)

Owner decisions, 2026-11-23. This requirement supersedes the MVP note that
deferred R4.4–R4.10 and R5 for the bookmark tree. The sync design is inspired by
Floccus (three-way diff against a cache, ID mappings, failsafe, resumable runs).
The implementation is written independently and copies no Floccus code (Floccus
is MPL-2.0, this repository is Apache-2.0).

**User Story:** As the owner, I want folders, moves, order, renames and deletions
to converge between my browsers and the vault, without anything outside my chosen
root being touched and without a stale browser silently destroying data.

### Acceptance Criteria

1. **R17.1** THE SYSTEM SHALL support folder create, rename, move and delete
   through the API and the dashboard, with nested folders, no loops, a maximum
   depth, and protected system folders (Stash).
2. **R17.2** THE SYSTEM SHALL record every create, update, move, reorder and
   delete of a folder or bookmark in `sync_changes`, and SHALL expose
   `GET /api/sync/changes?since=<cursor>` returning upserts and tombstones.
3. **R17.3** WHEN a cursor is older than the 90-day retention window, THE SYSTEM
   SHALL return `410` with code `cursor_expired` and the extension SHALL do a full
   resync.
4. **R17.4** THE SYSTEM SHALL accept `POST /api/sync/ops` batches whose operations
   carry a `clientOpId` (idempotent per device) and a `baseVersion`; replaying a
   batch SHALL NOT change state and SHALL return the original results.
5. **R17.5** WHEN a delete carries a `baseVersion` older than the current
   version, THE SYSTEM SHALL refuse it with status `conflict` (an edit wins over a
   delete).
6. **R17.6** WHEN a batch would delete more than max(5, 20%) of the owner's live
   items, THE SYSTEM SHALL refuse it unless `confirm` is true.
7. **R17.7** THE SYSTEM SHALL list deleted bookmarks in a "Recently deleted" view
   and SHALL restore them on request, handling a URL that is live again.
8. **R17.8** THE EXTENSION SHALL sync only inside the sync root. The default root
   is the `AstralSync` folder. The owner MAY pick another folder after an
   explicit confirmation. THE EXTENSION SHALL never choose the browser's top-level
   root node and SHALL never read, write, move or delete anything outside the
   root.
9. **R17.9** THE EXTENSION SHALL compute a three-way diff of the local tree, the
   server state and the last-synced cache, using per-device ID mappings, and SHALL
   persist cache and mappings only after the server accepted the operations.
10. **R17.10** WHEN a run would delete or add more than max(5, 20%) of the items
    in the root, THE EXTENSION SHALL stop with status "Needs review", and SHALL
    continue only after an explicit approval. THE FAILSAFE SHALL NOT apply to the
    first sync. A run resuming an interrupted one within 30 minutes MAY do what
    that run was cleared for; anything beyond it SHALL be reviewed again.
11. **R17.11** THE FIRST SYNC (no cache) SHALL NOT delete anything; it merges by
    URL.
12. **R17.12** WHEN a run is interrupted, THE EXTENSION SHALL resume without
    duplicating or reverting items.
13. **R17.13** THE EXTENSION SHALL support the strategies merge, upload-only and
    download-only per device, plus push once and pull once.
14. **R17.14** WHERE notify-only is enabled, THE EXTENSION SHALL plan, stop before
    the failsafe, store only the pending counts, show a badge, and write nothing
    to the cache, mappings, browser or server.
15. **R17.15** THE EXTENSION SHALL offer a preview of planned changes before the
    owner approves them.
16. **R17.16** THE EXTENSION SHALL report ignored items (non-http URLs, URLs
    present in another folder) and SHALL keep a sync log of counts and opaque IDs
    only, never URLs, titles, tokens or tree contents.
17. **R17.17** WHEN the server is unreachable, THE EXTENSION SHALL retry with
    exponential backoff capped at one hour, reset on success, and retry at once
    when the browser comes back online.
18. **R17.18** THE SYSTEM SHALL keep history and tabs read-only; they never
    change bookmarks except through Promote.

## Requirement 18 — Quick Capture and Search from the Browser (R18)

**User story:** As the owner, I want to save a page or link into a folder of my
vault, and find a bookmark, without opening the dashboard.

Added 2026-11-24 (owner decision). Targets: Chrome, Edge and Firefox desktop.
Safari is deferred: it has no `bookmarks` or `omnibox` API and needs macOS and
Xcode to build.

### Acceptance Criteria

1. **R18.1** THE EXTENSION SHALL offer "Save to AstralSync" in the right-click
   menu of a page and of a link. The submenu SHALL be the vault's folder tree,
   nested, capped at 150 folders; beyond the cap it SHALL offer "More folders…".
   It SHALL also offer "New folder…". Both open a small window, because a menu
   cannot take typed input.
2. **R18.2** THE EXTENSION SHALL offer a keyboard shortcut (default
   Alt+Shift+S, changeable in the browser) that saves the active tab to Stash.
3. **R18.3** EVERY save SHALL end in a visible result in words: "Saved",
   "Already saved" or "Failed", with one short line saying why when it failed.
   The text SHALL contain no URL and no title. The toolbar badge SHALL NOT be
   used for this; it keeps showing sync status.
4. **R18.4** THE RESULT SHALL be shown as a small toast injected into the page
   (Shadow DOM, one element, written only, nothing read from the page). On pages
   where injection is impossible it SHALL fall back to the toolbar popup, and when
   the browser refuses to open it, to the toolbar tooltip. Never to the badge.
5. **R18.5** THE POPUP SHALL let the owner edit title, folder, tags and notes
   before saving the active tab, and SHALL show where the page is already saved.
6. **R18.6** THE EXTENSION SHALL answer the address-bar keyword `as` with at most
   five matching bookmarks. Enter opens the chosen one, or the dashboard search
   when none is chosen.
7. **R18.7** THE EXTENSION SHALL save every http(s) tab of the current window
   into one new folder, after confirming the count. Private windows and other
   schemes SHALL be skipped and counted.
8. **R18.8** THE POPUP SHALL list recent vault history and tabs with a Promote
   button, the only write. WHEN history or tab collection is off it SHALL say so.
9. **R18.9** THE EXTENSION SHALL cache the folder tree in `storage.local` and
   refresh it after sync, after a save and on the alarm.
10. **R18.10** THE EXTENSION SHALL NOT read page content, cookies or form data.
    New permissions are `contextMenus` (valid in Firefox as an alias of `menus`) and `scripting`.
11. **R18.11** Edge SHALL have its own build target. Firefox behaviour is
    documented as untested until the owner has run it against a vault.

## Requirement 19 — Import and Export (R19)

**User story:** As the owner, I want to bring my bookmarks in from other
browsers and bookmark apps, and take them out again, without a cloud account.

Added 2026-11-28 (owner decision). Surfaces: web (≥961px), installed PWA
(≤960px) and the extension's Options and popup. All three call the same server
endpoints. Every format has its own parser; the server detects the format
itself and the owner can override the guess in the preview.

### Import formats

Each parser is written from the source app's own documentation or from a real
export, and has a fixture in `server/internal/transfer/testdata/`. A format
whose file layout could not be confirmed is not offered.

| ID | File | Used by | Source of the layout |
|---|---|---|---|
| `netscape-html` | HTML | Chrome, Edge, Brave, Firefox, Safari, Linkding, Shiori, Pinboard, Raindrop, Linkwarden | de-facto Netscape format; `TAGS`, `ADD_DATE`, `<DD>` |
| `xbel` | XML | Floccus (its sync file), other XBEL tools | XBEL 1.0; Floccus syncs XBEL or HTML files and has no bookmark export of its own |
| `firefox-json` | JSON | Firefox "Backup" | Mozilla places backup |
| `chrome-json` | JSON | the `Bookmarks` file of Chrome, Edge, Brave | Chromium profile |
| `linkwarden-json` | JSON | Linkwarden `backup.json` | `collections[].links[]` |
| `karakeep-json` | JSON | Karakeep (Hoarder) export | `bookmarks[]`, `lists[]` |
| `pinboard-json` | JSON | Pinboard | `href`, `description`, `extended`, `tags`, `time` |
| `omnivore-json` | JSON | Omnivore (array form) | `title`, `url`, `labels`, `savedAt` |
| `pocket-csv` | CSV | Pocket | `title,url,time_added,tags,status`; tags split on `|` |
| `raindrop-csv` | CSV | Raindrop export and import template | `folder,url,title,note,tags,created`, plus the extra columns of the export; nested folders as `a/b/c` |
| `generic-csv` | CSV | a spreadsheet | header row with `url` and any of `title`, `folder`, `tags`, `note`, `created` |
| `url-list` | text | anything | one address per line |
| `astralsync-json` | JSON | this app's own export | R19.9 |

Not offered until verified against a real file: Wallabag, Omnivore ZIP, OPML,
Safari Reading List.

### Acceptance Criteria

1. **R19.1** THE SERVER SHALL detect the format from the file's content, not its
   name. WHEN no parser recognises the file it SHALL answer `422
   unknown_format` and import nothing. THE PREVIEW SHALL name the detected
   format and let the owner pick another one.
2. **R19.2** IMPORT SHALL be two steps. `POST /api/import/preview` parses the
   file and returns counts (folders, bookmarks, new, duplicates, skipped with
   reasons, tags) and a `previewId`. `POST /api/import` applies that preview.
   Nothing is written by the preview. A preview is kept in memory for 15
   minutes; an expired one answers `410 preview_expired`.
3. **R19.3** IMPORTED items SHALL go into one new folder named `Imported
   <YYYY-MM-DD>` in the owner's chosen parent (default: top level), with the
   source's folders recreated inside it. Folders deeper than 8 levels SHALL be
   flattened into the deepest allowed one. Bookmarks the source keeps outside a
   folder SHALL go directly into the import folder.
4. **R19.4** TAGS, NOTES (description) and the added date SHALL be kept when the
   source has them. A date that is missing, unparsable, before 1990 or more than
   a day in the future SHALL become the import time.
5. **R19.5** ONLY `http` and `https` addresses SHALL be imported. Anything else
   (`javascript:`, `data:`, `file:`, `place:`, empty) SHALL be skipped and counted
   by reason. Addresses are normalised with `model.NormalizeURL`.
6. **R19.6** A bookmark whose normalised address is already in the vault, or
   earlier in the same file, SHALL be skipped and counted as a duplicate.
   Existing bookmarks SHALL NOT be changed.
7. **R19.7** APPLY SHALL run in one database transaction: it completes or
   writes nothing. Every created folder and bookmark SHALL appear in
   `sync_changes` in the same transaction, so paired browsers receive them
   through normal sync and the R17 failsafe applies there.
8. **R19.8** EACH import SHALL be recorded (`imports`: id, format, time, counts)
   and every bookmark it created SHALL carry its `import_id`. `DELETE
   /api/import/{id}` SHALL move those bookmarks to Recently deleted (tombstones,
   90 days) and remove folders it created that are then empty.
9. **R19.9** EXPORT SHALL offer `GET /api/export?format=` with `netscape-html`,
   `csv` (the Raindrop columns, so Raindrop and the generic importer read it) and
   `astralsync-json` (version, folders, bookmarks, tags, notes, dates). Optional
   `folderId` limits it to one folder and its descendants. It contains no
   history, tabs, covers, device keys or deleted items.
10. **R19.10** A file exported by R19.9 and imported into an empty vault SHALL give
    the same folders, order, addresses, titles, notes, tags and dates
    (round-trip test for all three formats).
11. **R19.11** EXPORT SHALL escape every value for its format: HTML attributes and
    text, CSV quoting, and for CSV a leading `=`, `+`, `-` or `@` in a text cell
    gets a leading `'` (spreadsheet formula injection). The importer removes that
    `'` again.
12. **R19.12** LIMITS: a file up to 10 MB (`ASTRALSYNC_IMPORT_MAX_MB`, default 10;
    larger answers `413`), up to 100,000 bookmarks, titles cut at 500 and notes at
    5,000 characters. The XML parser SHALL NOT resolve external entities or DTDs.
13. **R19.13** IMPORT SHALL NOT contact any saved site. Covers and icons are
    fetched later by the existing "refresh metadata" action, one bookmark at a time.
14. **R19.14** AUTH: a web session (with CSRF on writes) or a device key.
    Imported bookmarks have no `source_device_id`, so they show as the Vault.
15. **R19.15** THE REQUEST LOG SHALL record the detected format, counts and
    result, never an address, title, filename or file content.
16. **R19.16** THE WEB AND PWA SHALL have Import and Export in Settings (phone: its own
    Settings screen, file chosen with the system picker). The flow is: choose file →
    preview (format, counts, skipped reasons, a format dropdown) → Import →
    result with an Undo. THE EXTENSION SHALL offer the same in Options; the
    popup's Sync tab links to it, because a popup closes when the file chooser opens. The extension only uploads to the vault; it never writes
    imported bookmarks into the browser. Sync carries them into the sync folder
    under the owner's direction setting.
17. **R19.17** THE UI SHALL be usable at 390px without horizontal overflow, name
    every control, announce the result in a live region, and use only tokens.

## Requirement 20 — Dashboard Clarity and State Honesty (R20)

**User Story:** As an owner, I want every status the dashboard shows to be true and to stay true, so that I never have to wonder whether an action worked or whether my browsers are in sync.

### Acceptance Criteria

1. **R20.1** `GET /api/history`, `GET /api/tabs` and the overview's recent history SHALL carry `bookmarked: true` on a row whose address is already a live bookmark. THE WEB AND PWA SHALL show such a row as Kept until the bookmark is deleted, not for a moment after pressing Keep.
2. **R20.2** WHILE one Keep is running, ONLY that row SHALL be busy. A Keep that finds the address already saved SHALL say "Already in Stash.", not "Kept in Stash.".
3. **R20.3** THE sync line on every page (top bar and sidebar on the web, Home on the phone) SHALL be computed from the paired browsers: needs review, changes waiting, online ("Synced") or the time of the last sync. It SHALL NOT claim health it did not measure. The Devices page SHALL call skipped items "skipped on purpose", not "not synced", and SHALL give a browser that needs review a **What to do** action (web button, phone menu) that says where to act: the extension's Sync tab, with Apply once, Cancel and Preview.
4. **R20.4** `index.html` SHALL paint the shape of the signed-in app (sidebar, top bar, rows) before the bundle loads, except on `/login` and `/share-target`, and the session check SHALL show the same shape. A render error SHALL show a screen with a Reload button and the error name and message, never a blank page. The service worker SHALL be registered with `updateViaCache: "none"`.
5. **R20.5** The Library's "All bookmarks" count SHALL be the vault total whatever the search, folder or browser narrows the list to. Folder pills (web) and folder rows (phone, Home) SHALL hide folders that hold nothing, but keep the Stash and the folder being viewed.
6. **R20.6** A row of chips that scrolls sideways SHALL fade the side that hides chips, and the page SHALL leave room under its last row for the floating tab bar and its fade. The phone's navigation bar title SHALL sit on the page colour (the scroll edge holds 100% to the middle of the bar), never over a cover or folder. The phone's navigation bar title SHALL sit on the page colour (the scroll edge holds 100% to the middle of the bar), never over a cover or folder.
7. **R20.7** Recently deleted SHALL offer **Delete forever** for one bookmark and **Empty trash** for all, each after a confirmation, on the web and the phone: `DELETE /api/bookmarks/deleted/{id}` and `DELETE /api/bookmarks/deleted`, web session with CSRF only, answering `{ purged }`. A browser that has not synced yet SHALL still receive the deletion.
8. **R20.8** WHERE the web shows a list by day on the phone (History), THE web table SHALL show the same day headings. A Tags column with no tag in the list SHALL be hidden. A bookmark or visit without an icon SHALL show a colour taken from its host, and an IP address a server glyph, not a letter or digit; the History and Open tabs tables show that icon in front of the page, as the phone does.
9. **R20.9** `?` (also Shift+/ reported as `/`) SHALL open a list of the keyboard shortcuts: the full list at ≥961px, a short one in the narrow layout, which has no search field, palette or sidebar. Settings SHALL NOT show a choice before the saved value arrives. A delete SHALL close its dialog and show its toast as soon as the server answers.
10. **R20.10** A cover whose shape is far from its box SHALL be shown whole over a blurred copy of itself instead of cropped.
11. **R20.11** EVERY form that saves one bookmark (Share target, Add bookmark on the web and the phone, the extension popup) SHALL offer **Save** and **Save and open**. Save saves and closes the form by itself (the popup leaves the result as a toast in the page, and stays open with the result only when the page cannot show it); Save and open also opens the bookmark's folder in the vault's Library. Enter in a field means Save.

## Requirement 21 — Motion Across Every Surface (R21)

**User Story:** As an owner, I want the app to show what changed through short, consistent motion on the web and the installed app, without it ever slowing me down or hiding content.

### Acceptance Criteria

1. **R21.1** Motion SHALL use one scale defined in the design tokens: `--motion-micro` 120ms, `--motion-fast` 200ms, `--motion-base` 300ms and `--motion-slow` 450ms on `--ease-out`. Motion that existed before (phone push and pop, tab bar collapse and auto-hide, collapsing large title, sliding pills, layout morph, sheets, toasts, Keep → Kept) SHALL keep its trigger and timing.
2. **R21.2** Motion SHALL animate only `transform` and `opacity`, through the `motion` library, the View Transitions API or a CSS transition. No new animation library.
3. **R21.3** ON a web route change the page SHALL fade in and rise. Rows SHALL appear once on first render, staggered (web 30ms apart up to 10 rows, phone 24ms up to 7), and rows below the fold SHALL NOT animate. Content that replaces a loading skeleton SHALL fade in. The boot shell SHALL fade out over the app.
4. **R21.4** WHEN the rows of the Library, History or Open tabs change (filter, sort, add, delete, Keep), rows that stay SHALL glide to their new place, new rows SHALL rise in and removed rows SHALL fade out, near the viewport only and capped per kind. A Library search, folder, sort or tag change SHALL keep the current rows until the new ones arrive.
5. **R21.5** ON the web, cards and tiles SHALL lift with a soft shadow on hover, buttons SHALL dip 2% when pressed, a dialog SHALL fade in from 97% with its backdrop, covers SHALL fade in once loaded, and the theme switch SHALL cross-fade the page. Headings and stat cards that start below the fold SHALL rise in when scrolled into view.
6. **R21.6** Nothing SHALL wait on an animation: content is clickable throughout and focus handling is unchanged. Under `prefers-reduced-motion` every entrance, glide, lift and cross-fade SHALL be instant or a plain fade.
7. **R21.7** No animation SHALL run while nobody can see it. Scrolling the History table (500 rows, 4x CPU throttling) SHALL cost at most 4ms of style recalculation a frame.
8. **R21.8** EVERY single-choice control SHALL show its selection as one highlight that slides to the chosen item: the sidebar, the tab bar, filter chips, browser and search-scope chips, the layout toggle, segmented controls (theme, history retention) on the web and the phone, and the extension's popup tabs and Sync direction. The web Settings theme choice SHALL be a segmented control like the history choice under it.
9. **R21.9** WHEN a filter chip is pressed, the rows on screen SHALL reveal again one by one instead of gliding. WHEN a tab is chosen in the phone's tab bar, the new page's rows SHALL reveal one by one inside the cross-fade. A push or pop SHALL keep its rows still.
