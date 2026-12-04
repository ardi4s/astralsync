# Design Document — AstralSync

> **How to read this document.** Sections 1–16 are the original target design.
> Where they describe the delivered state they say so (5.2, 5.8 and the notes
> marked "Delivered"). Retention (4.5), the sync engine (6), the extension (7),
> AI (9), security details and data controls (10.2–10.4), the demo script (14.2)
> and the traceability table (15) are target design and partly not built. The
> bookmark sync that shipped is described in the addendum "full two-way bookmark
> sync (R17)" near the end; the source of truth for what is done is `tasks.md`.

## 1. Overview

AstralSync is a three-part monorepo that behaves like one product:

```text
Browser extension (WXT + TypeScript, MV3)
        │  two-way bookmark sync in one folder + opt-in history/tab push
        ▼
Go server (single binary, SQLite, REST)
        │  same-origin static dashboard + API
        ▼
React 19 + Vite PWA (dashboard, search, share target)
```

The design deliberately separates two data planes:

- **Curated plane** — bookmarks, folders, and tags. Durable, versioned, two-way synced, tombstoned.
- **Ephemeral plane** — history events and active tabs. Push-only, read-only in the dashboard, retention/TTL bounded.

The **Promote to Bookmark** bridge is the product's signature move: an ephemeral item becomes a curated bookmark, enters the change log, and is stitched into every paired browser.

### 1.1 Design Goals

1. **One command to run** a self-hosted instance; one binary plus a SQLite file.
2. **No silent data loss** in bookmark sync; every mutation is idempotent and observable.
3. **Honest browser support**: full desktop parity where APIs exist; explicit degradation elsewhere.
4. **A demo that fits in three minutes** and works without cloud accounts.
5. **A distinct Kiroween identity** that remains a usable product, not a costume.

### 1.2 Non-Goals

Multi-tenant auth, E2EE, page-content indexing, native mobile apps, Safari/iOS extensions, collaborative editing, and field-level conflict merge.

## 2. Key Decisions

| ID | Decision | Rationale | Consequence |
|---|---|---|---|
| D1 | Server is canonical for curated data | Browsers cannot coordinate; server needs one ordered history | Per-record LWW; no field merge in MVP |
| D2 | SQLite with WAL + pure-Go driver (`modernc.org/sqlite`) | Single binary, no CGO, easy self-hosting | Must manage write concurrency and backups |
| D3 | Global monotonic change sequence per owner | Simple, gap-free cursor semantics | Cursor is a `seq`, not a timestamp |
| D4 | Folder tree two-way; tags server-only | Browsers have folders but no portable tags | Tags never risk being flattened into folders |
| D5 | Near-real-time, not hard realtime | MV3 service workers are ephemeral | 60s p95 target; immediate push when online |
| D6 | Chrome Android via PWA Share Target only | Chrome Android has no extension platform | No claim of Chrome mobile bookmark/tab sync |
| D7 | Firefox Android best-effort with capability detection | API subset varies by version | UI disables unsupported features explicitly |
| D8 | Go serves the React/Vite static build from `web/dist` in release | Preserves single-binary claim | Same-origin cookies, simpler deployment |
| D9 | AI is optional and server-side | Privacy and key safety | Keyword search is first-class; AI is deferred in this MVP |
| D10 | No E2EE in MVP | Server-side search requires plaintext metadata | Documented trade-off; no misleading privacy claims |
| D11 | PWA share handled by the React `/share-target` route with GET | Android can hand query params to the installed PWA; no multipart parser needed | The client extracts the URL and POSTs with cookie + CSRF; the server validates and dedupes |
| D12 | Client-side React SPA with React Router | One auth/CSRF path for dashboard and share fallbacks | Go owns static serving and the SPA fallback; SSE is deferred |

## 3. System Architecture

### 3.1 Context Diagram

```mermaid
flowchart LR
    Owner[Owner] -->|HTTPS| Web[React PWA Dashboard]
    Owner -->|Browser UI| Ext[WXT Extension]
    Mobile[Android Share Sheet] -->|Web Share Target| Web
    Web -->|REST, session cookie + CSRF| API[Go Server]
    Ext -->|REST, device API key| API
    API --> DB[(SQLite)]
    API -->|optional metadata| AI[AI Provider]
    API -->|static files| Web
    Ext -->|Bookmarks / History / Tabs APIs| Browser[Chrome / Edge / Brave / Firefox]
```

### 3.2 Container / Process View

```mermaid
flowchart TB
    subgraph BrowserProcess["Browser"]
        Native[Bookmark, History, Tabs APIs]
        SW[MV3 Service Worker / Background]
        Popup[Popup + Options]
        SW <--> Native
        Popup <--> SW
    end

    subgraph ServerProcess["Go process :8080"]
        Router[HTTP Router + Middleware]
        Auth[Auth / Session / CSRF]
        Sync[Snapshot + Bookmark Service]
        History[History + Tabs Ingest]
        Search[Keyword Search]
        Worker[Maintenance Worker]
        Static[Embedded React Build]
        Router --> Auth --> Sync
        Router --> History
        Router --> Search
        Router --> Static
        Sync --> SQLite[(SQLite WAL)]
        History --> SQLite
        Search --> SQLite
        Worker --> SQLite
        Worker -->|optional, deferred| Provider[OpenAI-compatible API]
    end

    SW -->|REST /api| Router
    Web[PWA] -->|REST /api| Router
    Web -->|GET /| Static
```

### 3.3 Monorepo Layout

```text
.
├── .kiro/
│   ├── specs/astral-sync/
│   │   ├── requirements.md
│   │   ├── design.md
│   │   └── tasks.md
│   ├── steering/
│   │   ├── product.md
│   │   ├── tech.md
│   │   ├── structure.md
│   │   └── geist.md
│   └── hooks/
├── server/
│   ├── cmd/astralsync/main.go
│   ├── internal/
│   │   ├── api/          # HTTP handlers, middleware, DTOs
│   │   ├── auth/         # sessions, API keys, CSRF
│   │   ├── config/       # environment
│   │   ├── meta/         # page metadata fetch
│   │   ├── media/        # cached cover and icon files
│   │   ├── model/        # shared models, sync operation types, URL normalization
│   │   ├── store/        # SQLite, migrations, seed, queries, change feed, sync ops
│   │   ├── thumb/        # cover cards
│   │   └── webui/        # static files + SPA fallback
│   └── go.mod
├── extension/
│   ├── entrypoints/
│   │   ├── background.ts
│   │   ├── popup/
│   │   └── options/
│   ├── src/lib/          # config, sync orchestration, root picker, schedule, log
│   ├── src/lib/sync/     # sync engine and the root-guarded bookmarks adapter
│   ├── wxt.config.ts
│   └── package.json
├── web/
│   ├── src/pages/
│   ├── src/components/
│   │   ├── app/          # shell, navigation, page headers
│   │   └── ui/           # Geist primitives
│   ├── src/styles/       # app-level composition only
│   ├── src/lib/
│   ├── public/manifest.webmanifest
│   ├── vite.config.ts
│   └── package.json
├── packages/
│   └── design-tokens/    # raw Geist tokens, typography, primitives
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── security.md
│   └── decisions/
├── .github/workflows/ci.yml
├── Dockerfile
├── docker-compose.yml
├── LICENSE
├── README.md
└── (SUBMISSION.md, local draft, git-ignored)
```

The design-token package is the only source of visual constants. `web` and `extension` consume it; no app may redeclare a raw Geist value. This keeps the dashboard and extension popup on one visual system and makes theme changes mechanical.

### 3.4 Request Flow

1. Extension or dashboard authenticates with either a device bearer key or an owner session cookie. A bearer key wins when both are present; an invalid bearer does not fall back to the cookie.
2. Middleware resolves the principal, owner, device (if any), and CSRF requirement.
3. Bookmark creation validates the URL, normalizes it, and relies on a partial unique index for dedupe.
4. Cookie mutations run with `X-CSRF-Token`; device mutations are authenticated by the bearer key.
5. The extension pulls the change feed (a snapshot on the first run) and pushes idempotent operations for its sync folder (see the R17 addendum).
6. The dashboard invalidates React Query keys after mutations. SSE invalidation is deferred with the delta protocol.

## 4. Data Model

### 4.1 Entity Relationship Diagram

```mermaid
erDiagram
    OWNER ||--o{ DEVICE : owns
    OWNER ||--o{ WEB_SESSION : has
    OWNER ||--o{ BOOKMARK_FOLDER : owns
    OWNER ||--o{ BOOKMARK : owns
    OWNER ||--o{ HISTORY_EVENT : owns
    OWNER ||--o{ ACTIVE_TAB : owns
    OWNER ||--o{ TAG : owns
    BOOKMARK_FOLDER ||--o{ BOOKMARK_FOLDER : contains
    BOOKMARK_FOLDER ||--o{ BOOKMARK : contains
    BOOKMARK }o--o{ TAG : tagged
    DEVICE ||--o{ BOOKMARK_DEVICE_LINK : maps
    DEVICE ||--o{ DEVICE_ROOT_LINK : maps
    DEVICE ||--o{ SYNC_OPERATION : submits
    DEVICE ||--o{ HISTORY_EVENT : produces
    DEVICE ||--o{ ACTIVE_TAB : reports
    HISTORY_EVENT ||--o| PROMOTION : source
    ACTIVE_TAB ||--o| PROMOTION : source
    PROMOTION }o--|| BOOKMARK : creates
    OWNER ||--o{ SYNC_CHANGE : emits
    BOOKMARK ||--o{ EMBEDDING : indexed
    HISTORY_EVENT ||--o{ EMBEDDING : indexed
```

### 4.2 Core Tables

All timestamps are UTC RFC 3339 strings. IDs are UUIDv7 strings generated server-side unless noted. Every owner-scoped table includes `owner_id` even in the single-owner MVP so future multi-user migration is mechanical.

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE owners (
    id          TEXT PRIMARY KEY,
    created_at  TEXT NOT NULL
);

CREATE TABLE web_sessions (
    id            TEXT PRIMARY KEY,
    owner_id      TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    token_hash    BLOB NOT NULL UNIQUE,
    csrf_token    TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    last_seen_at  TEXT NOT NULL,
    expires_at    TEXT NOT NULL
);

CREATE TABLE devices (
    id               TEXT PRIMARY KEY,
    owner_id         TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    browser          TEXT NOT NULL,
    platform         TEXT NOT NULL,
    capabilities_json TEXT NOT NULL DEFAULT '{}',
    api_key_hash     BLOB NOT NULL,
    api_key_prefix   TEXT NOT NULL,
    created_at       TEXT NOT NULL,
    last_seen_at     TEXT,
    revoked_at       TEXT
);

CREATE TABLE pairing_codes (
    id          TEXT PRIMARY KEY,
    owner_id    TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    code_hash   BLOB NOT NULL,
    expires_at  TEXT NOT NULL,
    used_at     TEXT,
    created_at  TEXT NOT NULL
);

CREATE TABLE bookmark_folders (
    id           TEXT PRIMARY KEY,
    owner_id     TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    parent_id    TEXT REFERENCES bookmark_folders(id),
    name         TEXT NOT NULL,
    position     INTEGER NOT NULL DEFAULT 0,
    system_kind  TEXT NOT NULL DEFAULT 'custom'
                 CHECK (system_kind IN ('bar','menu','other','mobile','stash','custom')),
    version      INTEGER NOT NULL DEFAULT 1,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);

CREATE UNIQUE INDEX ux_folder_system_root
    ON bookmark_folders(owner_id, system_kind)
    WHERE parent_id IS NULL AND system_kind <> 'custom';

CREATE TABLE bookmarks (
    id             TEXT PRIMARY KEY,
    owner_id       TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    folder_id      TEXT NOT NULL REFERENCES bookmark_folders(id),
    title          TEXT NOT NULL,
    url            TEXT NOT NULL,
    normalized_url TEXT NOT NULL,
    description    TEXT,
    favicon_url    TEXT,
    position       INTEGER NOT NULL DEFAULT 0,
    version        INTEGER NOT NULL DEFAULT 1,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL,
    deleted_at     TEXT
);

CREATE INDEX ix_bookmarks_owner_folder
    ON bookmarks(owner_id, folder_id, deleted_at);
CREATE INDEX ix_bookmarks_owner_normalized
    ON bookmarks(owner_id, normalized_url, deleted_at);

CREATE TABLE tags (
    id              TEXT PRIMARY KEY,
    owner_id        TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    created_at      TEXT NOT NULL,
    UNIQUE(owner_id, normalized_name)
);

CREATE TABLE bookmark_tags (
    bookmark_id TEXT NOT NULL REFERENCES bookmarks(id) ON DELETE CASCADE,
    tag_id      TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source      TEXT NOT NULL CHECK (source IN ('manual','ai')),
    created_at  TEXT NOT NULL,
    PRIMARY KEY (bookmark_id, tag_id)
);

CREATE TABLE sync_changes (
    seq           INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id      TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    entity_type   TEXT NOT NULL CHECK (entity_type IN ('folder','bookmark')),
    entity_id     TEXT NOT NULL,
    operation     TEXT NOT NULL CHECK (operation IN ('upsert','delete')),
    version       INTEGER NOT NULL,
    snapshot_json TEXT,
    changed_at    TEXT NOT NULL
);

CREATE INDEX ix_sync_changes_owner_seq ON sync_changes(owner_id, seq);

CREATE TABLE bookmark_device_links (
    device_id            TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    entity_type          TEXT NOT NULL CHECK (entity_type IN ('folder','bookmark')),
    entity_id            TEXT NOT NULL,
    native_id            TEXT NOT NULL,
    native_parent_id     TEXT,
    last_applied_version INTEGER NOT NULL DEFAULT 0,
    state                TEXT NOT NULL DEFAULT 'synced'
                         CHECK (state IN ('synced','pending','conflict')),
    PRIMARY KEY (device_id, entity_type, entity_id),
    UNIQUE (device_id, entity_type, native_id)
);

CREATE TABLE sync_operations (
    op_id         TEXT PRIMARY KEY,
    owner_id      TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    device_id     TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    response_json TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

CREATE INDEX ix_sync_operations_created ON sync_operations(created_at);

CREATE TABLE device_root_links (
    device_id  TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    root_kind  TEXT NOT NULL,
    native_id  TEXT NOT NULL,
    PRIMARY KEY (device_id, root_kind)
);

CREATE TABLE device_sync_state (
    device_id       TEXT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
    last_pulled_seq INTEGER NOT NULL DEFAULT 0,
    last_acked_seq  INTEGER NOT NULL DEFAULT 0,
    last_success_at TEXT,
    last_error      TEXT
);
```

### 4.3 Ephemeral Tables

```sql
CREATE TABLE history_events (
    id             TEXT PRIMARY KEY,
    owner_id       TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    device_id      TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    url            TEXT NOT NULL,
    normalized_url TEXT NOT NULL,
    title          TEXT NOT NULL DEFAULT '',
    browser        TEXT NOT NULL,
    favicon_url    TEXT,
    visited_at     TEXT NOT NULL,
    dedupe_key     TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    expires_at     TEXT NOT NULL,
    UNIQUE(owner_id, dedupe_key)
);

CREATE INDEX ix_history_owner_visited
    ON history_events(owner_id, visited_at DESC);
CREATE INDEX ix_history_owner_expiry
    ON history_events(owner_id, expires_at);

CREATE TABLE active_tabs (
    id             TEXT PRIMARY KEY,
    owner_id       TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    device_id      TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    native_tab_id  TEXT NOT NULL,
    window_id      TEXT,
    url            TEXT NOT NULL,
    normalized_url TEXT NOT NULL,
    title          TEXT NOT NULL DEFAULT '',
    favicon_url    TEXT,
    active         INTEGER NOT NULL DEFAULT 0,
    pinned         INTEGER NOT NULL DEFAULT 0,
    last_seen_at   TEXT NOT NULL,
    expires_at     TEXT NOT NULL,
    UNIQUE(device_id, native_tab_id)
);

CREATE INDEX ix_active_tabs_owner_expiry
    ON active_tabs(owner_id, expires_at);

CREATE TABLE promotions (
    id              TEXT PRIMARY KEY,
    owner_id        TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    source_type     TEXT NOT NULL CHECK (source_type IN ('history','tab')),
    source_id       TEXT NOT NULL,
    bookmark_id     TEXT NOT NULL REFERENCES bookmarks(id),
    idempotency_key TEXT NOT NULL,
    created_at      TEXT NOT NULL,
    UNIQUE(owner_id, source_type, source_id),
    UNIQUE(owner_id, idempotency_key)
);
```

### 4.4 AI, Search, and Settings Tables

```sql
CREATE TABLE embeddings (
    owner_id     TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    entity_type  TEXT NOT NULL CHECK (entity_type IN ('bookmark','history')),
    entity_id    TEXT NOT NULL,
    model        TEXT NOT NULL,
    dim          INTEGER NOT NULL,
    vector       BLOB NOT NULL,
    content_hash TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    PRIMARY KEY (owner_id, entity_type, entity_id, model)
);

CREATE TABLE ai_jobs (
    id           TEXT PRIMARY KEY,
    owner_id     TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    entity_type  TEXT NOT NULL CHECK (entity_type IN ('bookmark','history')),
    entity_id    TEXT NOT NULL,
    kind         TEXT NOT NULL CHECK (kind IN ('embed','tag')),
    status       TEXT NOT NULL DEFAULT 'queued'
                 CHECK (status IN ('queued','running','done','failed','dead')),
    attempts     INTEGER NOT NULL DEFAULT 0,
    next_run_at  TEXT NOT NULL,
    last_error   TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    UNIQUE(owner_id, entity_type, entity_id, kind)
);

CREATE INDEX ix_ai_jobs_due ON ai_jobs(status, next_run_at);

CREATE TABLE ai_usage (
    day           TEXT NOT NULL,
    owner_id      TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    requests      INTEGER NOT NULL DEFAULT 0,
    input_tokens  INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, owner_id)
);

CREATE TABLE settings (
    owner_id   TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
    key        TEXT NOT NULL,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, key)
);
```

Search indexes are standalone FTS5 tables, updated in the same transaction as the entity mutation. Standalone tables avoid external-content rowid complications with TEXT primary keys.

```sql
CREATE VIRTUAL TABLE bookmark_fts USING fts5(
    entity_id UNINDEXED,
    title,
    url,
    description,
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE VIRTUAL TABLE history_fts USING fts5(
    entity_id UNINDEXED,
    title,
    url,
    tokenize = 'unicode61 remove_diacritics 2'
);
```

### 4.5 Retention and Maintenance

| Data | Default lifetime | Mechanism |
|---|---|---|
| Bookmark tombstones | Target 30 days; delivered 90 days | `deleted_at` + daily purge (delivered) |
| Sync change log | Delivered: 90 days | daily purge; older cursors get `410 cursor_expired` |
| History events | 30 days (1–365 configurable) | Target: `expires_at` + hourly purge. Not built: only new events older than retention are refused |
| Active tabs | 2 minutes since last heartbeat | Target: TTL purge. Not built: a complete snapshot replaces the device's rows |
| Web sessions | 7 days absolute (no idle timeout) | expired sessions are rejected; rows are not cleaned up |
| AI jobs | 30 days after terminal state | Target only; no AI tables are built |
| Embeddings | Until content changes or AI disabled | Target only; not built |
| Sync operation results (`clientOpId`) | 7 days | daily purge (delivered) |
| Pairing codes | 10 minutes | expired codes are refused; rows are not cleaned up |

Delivered: one goroutine purges tombstones, the change log and operation
results at start and every 24 hours. Target: maintenance runs in a single goroutine with a lease row in `settings` (or a `maintenance_lease` table) to avoid duplicate work if the process is temporarily scaled. For the MVP one replica is expected; the lease still makes restarts safe.

### 4.6 Canonical Folder Roots

Browser roots differ. The server owns canonical system roots and each device maps them to native roots.

| Canonical `system_kind` | Chromium | Firefox desktop | Firefox Android |
|---|---|---|---|
| `bar` | Bookmarks bar | Bookmarks Toolbar | Toolbar if present |
| `menu` | Created under Other bookmarks if needed | Bookmarks Menu | Menu if present |
| `other` | Other bookmarks | Other Bookmarks | Other if present |
| `mobile` | Created under Other bookmarks if needed | Mobile Bookmarks | Mobile Bookmarks |
| `stash` | AstralSync Stash under bar | AstralSync Stash under toolbar | AstralSync Stash under other |

`device_root_links` stores the actual native IDs per device. `Stash` is a real server folder and is the only automatic destination for Promote/Share. If `bar` is unavailable, the adapter picks the first available root in priority order and records that fallback in the device capability state.

## 5. API Contract

Base path: `/v1`. JSON unless noted. Max request body: 2 MiB. Max URL length: 8192; title 1024; description 4096; tag name 64.

### 5.1 Authentication

| Principal | Mechanism |
|---|---|
| Web dashboard | `astralsync_session` HttpOnly cookie + `X-CSRF-Token` for mutations |
| Extension | `Authorization: Bearer st_<random>` device API key |
| Pairing exchange | One-time pairing code in JSON body |
| Health | No auth |

Error envelope:

```json
{
  "error": {
    "code": "validation_error",
    "message": "url must use http or https",
    "requestId": "req_01J...",
    "details": { "field": "url" }
  }
}
```

| HTTP | Code | When |
|---|---|---|
| 400 | `validation_error` | Malformed JSON, invalid URL, bad field |
| 401 | `unauthorized` | Missing/expired session or device key |
| 403 | `forbidden` | Authenticated but not allowed (e.g. revoked device) |
| 404 | `not_found` | Entity not found for this owner |
| 409 | `conflict` / `deletion_guard` | A rule clash (duplicate sibling folder, live URL on restore), or a sync batch that deletes too much without `confirm`. Per-operation conflicts are reported inside a successful `/sync/ops` result |
| 410 | `gone` | Promotion source expired |
| 413 | `payload_too_large` | Batch or body exceeds limits |
| 422 | `unprocessable` | Semantically invalid but well-formed request |
| 429 | `rate_limited` | Limit exceeded; `Retry-After` included |
| 500 | `internal_error` | Unexpected server failure |
| 503 | `unavailable` | Database/readiness failure |

### 5.2 Endpoint Summary

All app routes are canonical under `/api`; the same handlers are registered under
`/v1` for the original contract. The current, complete list of delivered
routes is the API table in `README.md`, detailed in `docs/api.md`. In short:

- Public: `/healthz`, `/readyz`, `POST /api/auth/login`, `POST /api/devices/pair`, and
  `GET /api/auth/demo` (the demo account, only when `ASTRALSYNC_DEMO_LOGIN` is on; `404` otherwise, R16.11).
- Web only: `/api/auth/me`, `/api/devices` (list, pairing code, revoke).
  `/api/auth/logout` needs no session or CSRF; it clears the cookie if present.
- Session or device: overview; bookmarks (list, get, create, edit, delete, bulk
  delete, refresh metadata, cover, favicon, Recently deleted, restore); folders
  (list, create, rename/move, delete); history and tabs with Promote;
  `/api/sync/snapshot` and `/api/sync/changes`.
- Device only: `/api/sync/ops`, `/api/sync/status`, `/api/sync/history`,
  `/api/sync/tabs`.
- Page: `/share-target`.

Not built: `/sync/pull`, `/sync/push` and `/sync/ack` (replaced by
`/sync/changes` and `/sync/ops`), `/tags`, `/settings`, `/export`, `/ai/*`,
`PUT /devices/roots` and `/events` (SSE).

### 5.3 Snapshot Response

```json
{
  "cursor": 1204,
  "server_time": "2026-11-22T10:00:00Z",
  "folders": [
    {
      "id": "01J...",
      "parent_id": null,
      "name": "Bookmarks bar",
      "position": 0,
      "system_kind": "bar",
      "version": 2
    }
  ],
  "bookmarks": [
    {
      "id": "01J...",
      "folder_id": "01J...",
      "title": "Go by Example",
      "url": "https://gobyexample.com/",
      "normalized_url": "https://gobyexample.com/",
      "description": null,
      "favicon_url": "https://gobyexample.com/favicon.ico",
      "position": 3,
      "version": 7,
      "tags": [
        { "name": "go", "source": "manual" },
        { "name": "reference", "source": "ai" }
      ]
    }
  ]
}
```

### 5.4 Pull Response

```json
{
  "changes": [
    {
      "seq": 1205,
      "entity_type": "bookmark",
      "entity_id": "01J...",
      "operation": "upsert",
      "version": 8,
      "snapshot": {
        "id": "01J...",
        "folder_id": "01J...",
        "title": "Go by Example",
        "url": "https://gobyexample.com/",
        "normalized_url": "https://gobyexample.com/",
        "description": null,
        "favicon_url": "https://gobyexample.com/favicon.ico",
        "position": 3,
        "version": 8,
        "tags": [{ "name": "go", "source": "manual" }]
      }
    },
    {
      "seq": 1206,
      "entity_type": "bookmark",
      "entity_id": "01J...",
      "operation": "delete",
      "version": 2,
      "snapshot": null
    }
  ],
  "next_cursor": 1206,
  "has_more": false,
  "reset_required": false
}
```

### 5.5 Push Request and Response

```json
{
  "device_id": "01J...",
  "operations": [
    {
      "op_id": "op_01J...",
      "entity_type": "bookmark",
      "op": "create",
      "client_ref": "native-42",
      "base_version": 0,
      "data": {
        "folder_client_ref": "folder-native-7",
        "title": "A new bookmark",
        "url": "https://example.com/",
        "description": null,
        "favicon_url": null,
        "position": 0
      }
    }
  ]
}
```

```json
{
  "results": [
    {
      "op_id": "op_01J...",
      "status": "applied",
      "entity_id": "01J...",
      "version": 1,
      "conflict": false
    }
  ],
  "server_cursor": 1210
}
```

`op_id` is a client-generated UUID and is stored in a dedupe table (or an indexed `operation_id` column) for at least 7 days. Duplicate `op_id` returns the original result. A `base_version` mismatch does **not** reject the operation in MVP; the server applies receive-order LWW and sets `conflict: true` for diagnostics. This is an explicit trade-off documented in the README.

### 5.6 Promotion Request

```json
{
  "source_type": "history",
  "source_id": "01J...",
  "idempotency_key": "promote-01J...",
  "folder_id": null
}
```

Response `201` for a new bookmark, `200` for an existing one:

```json
{
  "created": true,
  "bookmark": {
    "id": "01J...",
    "folder_id": "01J...stash",
    "title": "Article",
    "url": "https://example.com/article",
    "version": 1
  }
}
```

`folder_id` is optional and defaults to Stash. A UI that wants “Promote to folder” can pass it later; the MVP always exposes Stash.

### 5.7 Invalidation

The MVP invalidates React Query keys directly after a mutation. There is no SSE
stream (`GET /api/events` is not built); the change-log cursor exists and is
used by the extension's sync (`GET /api/sync/changes`). The extension refreshes on its alarm, on relevant browser events, and
when the popup asks for a sync. This is enough for a 1–5 device vault and avoids
making the service worker hold a long-lived connection.

The target design keeps invalidation hints separate from data: when SSE returns,
it will only tell the dashboard which query keys to refetch, never carry the
record payload.

### 5.8 Validation and Limits

| Area | Delivered limit |
|---|---|
| JSON body | 2 MiB |
| URL | 8192 characters |
| History batch | 200 events per request |
| Tabs snapshot | 100 tabs per request |
| Pairing code | 6 digits, 10 minute expiry, single use |
| Device name/browser/platform | bounded strings |
| Bookmark/search listing | 500 rows per list; the sync snapshot is not capped |
| Sync batch | 200 operations; results kept 7 days |
| Tombstones and change log | 90 days |
| History retention | 30 days configured; purge job deferred |
| Tab TTL | `ASTRALSYNC_TAB_TTL_SECONDS` is parsed but not used yet; cleanup deferred |
| Login rate limit | 5 failures per client address, 20 per email, 15 minutes |
| Pairing rate limit | 5 wrong or expired codes per client address, 20 in total, 15 minutes |
| Sync rate limits | not built; use a reverse proxy |

## 6. Sync Engine

### 6.1 Cursor Semantics

- `sync_changes.seq` is a global autoincrement integer, filtered by `owner_id`.
- A snapshot returns `cursor = MAX(seq)` visible to the owner at read time.
- A pull returns changes `seq > cursor` in ascending order, capped at 500.
- `next_cursor` is the seq of the last returned change, not the server's current max, so no gaps are skipped.
- `reset_required` is true if the requested cursor is older than the oldest retained change and the device has not yet seen a full snapshot in the retention window.
- Timestamps never drive sync order.

### 6.2 Mutation Transaction

```text
BEGIN IMMEDIATE
  validate input and owner
  write entity row (version = version + 1)
  write bookmark_tags / FTS row
  INSERT INTO sync_changes (..., snapshot_json = canonical JSON)
COMMIT
  publish SSE invalidation (best effort)
  enqueue AI jobs (best effort, outside transaction)
```

If the transaction fails, no change-log entry exists. If the process crashes after commit but before SSE/AI enqueue, the change log is still correct; maintenance reconciles missing AI jobs by scanning content hashes.

### 6.3 Initial Reconciliation

```text
snapshot = GET /v1/sync/snapshot
native = adapter.readTree()

for folder in snapshot.folders (parents first):
    link = links.find(folder)
    if link missing: create native folder under mapped parent, store link
    else if native missing: recreate folder and store new native id
    else if version differs: update name/position

for bookmark in snapshot.bookmarks:
    link = links.find(bookmark)
    if link missing: create native bookmark under mapped folder
    else if native missing: recreate
    else if version differs: update title/url/parent/position

for link in links not present in snapshot:
    if entity is tombstoned or absent: delete native and remove link
```

The extension persists the snapshot cursor only after the entire reconciliation transaction succeeds. A partial failure keeps the old cursor and retries.

### 6.4 Normal Sync Loop

```text
on browser bookmark event:
    if event is caused by our own apply: ignore
    enqueue operation in IndexedDB
    schedulePushDebounced(2s)

on alarm (every 60s) or online:
    flush pending operations
    pull changes after cursor (loop while has_more)
    apply folders -> bookmarks -> deletions
    ack cursor
    update last-sync UI

on server mutation:
    append change log
    emit SSE invalidation (web)
```

Push is attempted before pull so local edits are not overwritten by an older server state before they are sent. The queue is durable and ordered by local sequence.

### 6.5 Applying Changes and Loop Suppression

Each native mutation performed by the extension is wrapped:

```text
withSuppressedEvents(nativeId, async () => {
    await adapter.upsert(entity, nativeId)
})
```

The content-scriptless background maintains a `Set<string>` of native IDs in flight and a short-lived hash of the exact values written. The bookmark event handler ignores events whose native ID is in the set or whose content hash matches a recently applied write. This is necessary because Chrome and Firefox event payloads differ and may not identify the writer.

### 6.6 Deletion and Tombstones

- Delete writes `deleted_at`, bumps version, removes the entity from FTS, and appends a `delete` change with no snapshot.
- Device links remain until the native deletion is applied, then are removed.
- A fresh device snapshot omits tombstoned entities, so a new browser never recreates a deleted bookmark.
- A stale device that missed a tombstone receives `reset_required` after the tombstone window and performs a snapshot reconciliation; any locally present bookmark not in the snapshot is deleted only if its link says it was server-managed.
- User-created bookmarks that were never linked (for example, created while the extension was disabled) are adopted during reconciliation rather than deleted.

### 6.7 Conflict Policy

- Record-level last-writer-wins by server receive order.
- No field-level merge.
- The server returns `conflict: true` when `base_version` is older than the current version; the UI may show a subtle “synced from another device” notice.
- The change log remains linear; there is no separate conflict branch.
- Property tests must prove that applying the same sequence twice yields the same final state.

### 6.8 Device Revocation

Revocation sets `devices.revoked_at`; device keys are checked on every request, so the key becomes unusable immediately. The device's queued operations are rejected. The owner may delete its history/tabs separately via data controls. Re-pairing creates a new device row and new links; old native bookmarks are treated as unlinked user data and can be adopted.

## 7. Extension Design

### 7.1 WXT Structure

```text
extension/
├── entrypoints/
│   ├── background.ts          # service worker / background script
│   ├── popup/index.html
│   ├── popup/main.tsx
│   ├── options/index.html
│   └── options/main.tsx
├── src/
│   ├── adapters/
│   │   ├── types.ts
│   │   ├── chromium.ts
│   │   ├── firefox.ts
│   │   └── detect.ts
│   ├── sync/
│   │   ├── queue.ts
│   │   ├── push.ts
│   │   ├── pull.ts
│   │   ├── reconcile.ts
│   │   └── suppress.ts
│   ├── collectors/
│   │   ├── history.ts
│   │   └── tabs.ts
│   ├── api/client.ts
│   ├── storage.ts
│   └── ui/
├── wxt.config.ts
└── package.json
```

### 7.2 Manifest and Permissions

| Permission | Why | Notes |
|---|---|---|
| `bookmarks` | Two-way sync | Optional on Firefox Android if API absent |
| `history` | History vault | Opt-in; read-only |
| `tabs` | Active tabs | Read-only; no content scripts |
| `storage` | API key, cursor, settings | `storage.local`; never `sync` for secrets |
| `alarms` | Periodic pull/heartbeat | MV3-safe |
| `notifications` | Optional sync errors | Not required for MVP |
| Host permission | Configured server origin | Required at runtime |

`wxt.config.ts` produces Chromium and Firefox manifests. Firefox adds `browser_specific_settings.gecko.id`; Chromium uses `minimum_chrome_version` and no Firefox keys. Brave and Edge use the Chromium artifact.

### 7.3 Browser Adapter Interface

```ts
export interface BrowserAdapter {
  readonly capabilities: {
    bookmarks: boolean;
    history: boolean;
    tabs: boolean;
    bookmarkRoots: RootKind[];
  };

  readBookmarkTree(): Promise<NativeNode[]>;
  createFolder(input: FolderInput, parentNativeId: string): Promise<string>;
  updateFolder(nativeId: string, input: FolderPatch): Promise<void>;
  deleteFolder(nativeId: string): Promise<void>;
  createBookmark(input: BookmarkInput, parentNativeId: string): Promise<string>;
  updateBookmark(nativeId: string, input: BookmarkPatch): Promise<void>;
  deleteBookmark(nativeId: string): Promise<void>;

  onBookmarkCreated(listener: (node: NativeNode) => void): void;
  onBookmarkChanged(listener: (node: NativeNode) => void): void;
  onBookmarkRemoved(listener: (node: NativeNode) => void): void;
  onBookmarkMoved(listener: (node: NativeNode) => void): void;

  queryHistory(since: number, until: number): Promise<HistoryItem[]>;
  onVisit(listener: (item: HistoryItem) => void): void;

  queryTabs(): Promise<NativeTab[]>;
  onTabEvent(listener: (event: TabEvent) => void): void;
}
```

`detect.ts` probes APIs at startup and stores a capability object on the device. The server stores it for display and support diagnostics, but the extension re-probes on every start rather than trusting stale server data.

### 7.4 MV3 Lifecycle and Queue

- All event listeners are registered at the top level of `background.ts`.
- Durable state lives in IndexedDB (`pending_ops`, `native_links`, `meta`) and `storage.local` (server URL, device ID, API key, settings).
- `chrome.alarms`/`browser.alarms` schedules:
  - `sync-tick` every 60 seconds.
  - `tab-heartbeat` every 30 seconds while a window is open.
  - `maintenance` every 6 hours for full reconciliation.
- On `runtime.onStartup`, `onInstalled`, and alarm wakeups, the worker rehydrates state and drains the queue.
- Writes to IndexedDB are transactional per batch; a crash leaves either the old or new queue state, never a partial operation.
- A simple lease in IndexedDB prevents overlapping sync runs in the same browser profile.

### 7.5 Bookmark Event Capture

- `create`: if the node is under a managed root or a folder created by AstralSync, enqueue `create`; otherwise adopt it only after the next full reconciliation (prevents importing unrelated browser data unexpectedly).
- `changed`: enqueue `update` with the current fields.
- `removed`: enqueue `delete` if a link exists; otherwise ignore.
- `moved`: enqueue `update` with the new parent and position.
- Event storms (for example, importing 2,000 bookmarks) are debounced and batched into at most 200 operations per push.

### 7.6 History Collector

- Opt-in in onboarding; default off.
- Initial import defaults to the last 7 days, with a maximum configurable window of 30 days to match server retention.
- Incremental `onVisited` events are batched every 15 seconds or 100 events.
- Only HTTP(S) URLs; private/incognito windows are excluded by browser policy and an explicit filter.
- Server dedupe key is `device_id + normalized_url + visited_at` (UTC millisecond precision).
- History failures never block bookmark sync; the popup shows a separate status.

### 7.7 Tabs Collector

- Full snapshot every 30 seconds and on `onCreated`, `onUpdated`, `onRemoved`, `onMoved`, `onActivated`, and window focus changes (debounced 500ms).
- Snapshot includes a `complete: true` flag. The server replaces the device's active set only for complete snapshots; an incomplete snapshot upserts but does not delete.
- TTL is 2 minutes; the server hides stale tabs even if no close event arrived.
- Private windows are excluded.
- Tabs are deduplicated by `(device_id, native_tab_id)`.

### 7.8 Pairing and Key Storage

1. Owner opens dashboard → Devices → Generate pairing code.
2. Popup/options asks for server URL and code.
3. Extension sends `POST /v1/devices/pair` with name, browser, platform, capabilities.
4. Server returns device ID + API key once.
5. Extension probes native roots and sends `PUT /v1/devices/roots` with the native IDs for `bar`, `menu`, `other`, `mobile`, and `stash` where available. The server persists them in `device_root_links` and returns the canonical root tree. If permission is granted later, the extension retries this step before the first reconciliation.
6. Extension stores key in `storage.local`; never in `storage.sync`, never in logs.
7. A “Forget device” action clears local secrets; server revocation is separate and preferred.

### 7.9 UI Surfaces

- **Popup:** connection state, last sync, pending count, “Sync now”, pause toggles for history/tabs, link to options.
- **Options:** server URL, pairing, device name, capability matrix, retention notice, AI consent link, diagnostics export (redacted).
- **Onboarding:** three steps — connect, choose what to sync, confirm privacy. Chrome Android shows a “Use the PWA share sheet” explanation instead of an install button.

### 7.10 Capability Matrix

| Capability | Chrome desktop | Edge desktop | Brave desktop | Firefox desktop | Firefox Android | Chrome Android |
|---|---|---|---|---|---|---|
| Two-way bookmarks | Yes | Yes | Yes | Yes | Best-effort | No |
| History push | Yes | Yes | Yes | Yes | Best-effort | No |
| Open tabs | Yes | Yes | Yes | Yes | Best-effort | No |
| PWA Share Target | Yes | Yes | Yes | Yes | Yes | Yes |
| Extension install | Yes | Yes | Yes | Yes | Yes (AMO) | No |

## 8. Web Dashboard and PWA

### 8.1 React and Vite Architecture

- React 19 SPA built with Vite 8; Go serves `web/dist` with an SPA fallback.
- React Router 7 owns routes; there is no server-side rendering.
- TanStack Query owns server state and cache invalidation.
- Tailwind CSS v4 consumes the shared `@astralsync/design-tokens` package through `@theme inline`; raw values live only in that package.
- Same-origin API calls; the browser sends the HttpOnly session cookie. Mutations add `X-CSRF-Token`.
- Auth is resolved by `/api/auth/me` and the protected-route guard.
- Screen files compose shared primitives; they may choose layout and density, but may not invent colors, font sizes, radii, shadows, or focus rings.
- The share target is a normal client route, so refresh, bookmarklet, and iOS Shortcut all use one code path.

### 8.2 Routes

| Route | Purpose |
|---|---|
| `/` | Overview (web and phone share one markup): counts, Stash, tags, folders, history from other browsers; web only: a Browsers list with each browser's state |
| `/bookmarks` | Curated library, folder rail, tags, keyword search, add dialog |
| `/history` | Read-only timeline, text filter, Promote |
| `/tabs` | Active tabs grouped by device, text filter, Promote |
| `/search` | Keyword search across the library |
| `/devices` | Pairing, device status, revoke |
| `/settings` | Theme, Android guide, bookmarklet, iOS Shortcut, logout |
| `/share-target` | Android share/PWA fallback save flow |
| `/login` | Owner login |
| `*` | Not-found page |

### 8.3 Data Fetching and State

- React Query owns server state; local state is UI-only.
- Query keys cover overview, bookmarks/folders, history, tabs, devices, and
  session.
- All cookie mutations go through the CSRF-aware helper in `web/src/lib/api.ts`.
- Session expiry from `/api/auth/me` sends the user to `/login?next=...`; the
  share route preserves the shared URL in that `next` path.
- No SSE stream is used in the MVP. Mutations invalidate the relevant keys
  directly.

### 8.4 PWA Manifest and Share Target

```json
{
  "id": "/",
  "name": "AstralSync",
  "short_name": "AstralSync",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#ffffff",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "share_target": {
    "action": "/share-target",
    "method": "GET",
    "params": {
      "title": "title",
      "text": "text",
      "url": "url"
    }
  }
}
```

### 8.5 Share Flow

```mermaid
sequenceDiagram
    actor U as Android user
    participant OS as Android share sheet
    participant PWA as React /share-target
    participant API as Go /api/bookmarks
    participant DB as SQLite
    U->>OS: Share URL to AstralSync
    OS->>PWA: GET /share-target?url=…&title=…&text=…
    PWA->>PWA: extract and validate first http(s) URL
    alt session valid
        PWA->>API: POST with cookie + X-CSRF-Token
        API->>API: validate, normalize, dedupe
        API->>DB: create Stash bookmark, or return existing
        API-->>PWA: 201 created / 200 duplicate
        PWA-->>U: Saved to Stash / Already in your vault
        PWA-->>U: redirect to /?shared=1 after 1.8s
    else session expired
        PWA-->>U: preserve URL, link to /login?next=…
    else invalid payload
        PWA-->>U: safe error + manual add
    end
```

The manifest's GET action hands query parameters to the installed PWA. The React
route waits for the session, extracts the first valid `http(s)` URL from `url`
or `text`, strips trailing prose punctuation and fragments, then calls
`POST /api/bookmarks` with the cookie and CSRF token. The server validates and
deduplicates again. The shared URL stays in the address for refresh, login, or
the iOS Shortcut.

### 8.6 Offline Behavior

- The service worker precaches `/`, the manifest, `/offline.html`, the icon
  set, and the favicon.
- Navigations are network-first with a cached-shell/offline fallback.
- Static assets are cache-first with a background network refresh.
- `/api/*` is never cached; authenticated data is not written to the cache.
- There is no queued offline-share replay in the MVP. A share that cannot reach
  the API shows the retry/manual-add state; this is documented as deferred.

### 8.7 Geist Design System

**Authority:** the Vercel Geist `design.md` (light) and `design.dark.md` (dark) are the only visual source. AstralSync does not define a parallel Kiroween palette, serif display face, or horror texture set. Kiroween identity is carried by one restrained stitched-seam motif, the product name, and plain copy.

#### 8.7.1 Token layers

1. **Raw layer** (`packages/design-tokens/src/colors.css`, `typography.css`, `spacing.css`, `materials.css`, `motion.css`): official Geist scales and exact values. No app overrides.
2. **Semantic layer** (`tokens.css`): role aliases such as `--background`, `--surface`, `--text`, `--muted`, `--border`, `--ring`, `--primary`, `--link`, `--success`, `--warning`, `--danger`, and `--info`. Each alias resolves to a raw Geist token for the active theme.
3. **Component layer** (`components.css`): button heights, input heights, table density, dialog surfaces, badge shapes, and focus behavior, all derived from the raw layer.
4. **App layer** (`web/src/styles/app.css`): shell widths, sidebar width, content gutters, and page-specific grid geometry only. It may not declare colors, type sizes, radii, or shadows.

The complete machine-readable token set is `packages/design-tokens/tokens.json`. `raw.css`, `p3.css` and `typography.css` are generated from it; the semantic and component layers are hand-written on top of those variables, and `audit:tokens` checks that apps use no raw colors.

#### 8.7.2 Color rules

Use the 10-step scales exactly as documented: `100` default background, `200` hover background, `300` active background, `400` default border, `500` hover border, `600` active border, `700` solid fill, `800` solid fill hover, `900` secondary text, `1000` primary text. Use `background-100` as the page and card surface, `background-200` only for subtle separation, `gray-alpha-*` for translucent dividers and hover layers, and solid `gray-*` for text.

| Role | Light | Dark |
|---|---|---|
| Page and card surface | `background-100` `#ffffff` | `background-100` `#000000` |
| Subtle separation | `background-200` `#fafafa` | `background-200` `#000000` |
| Primary text | `gray-1000` `#171717` | `gray-1000` `#ededed` |
| Secondary text | `gray-900` `#4d4d4d` | `gray-900` `#a0a0a0` |
| Default border | `gray-alpha-400` `#00000014` | `gray-alpha-400` `#ffffff24` |
| Focus ring | `blue-700` `#006bff` | `blue-900` `#47a8ff` |
| Link | `blue-700` `#006bff` | `blue-900` `#47a8ff` |
| Success | `green-700` `#28a948` | `green-900` `#00ca50` |
| Warning | `amber-700` `#ffae00` | `amber-700` `#ffae00` |
| Destructive | `red-800` `#ea001d` | `red-800` `#e2162a` |

Accent scales are semantic only. `amber` may mark a warning or a time-sensitive state, never ordinary metadata or decoration. The primary action is the Geist primary button: solid `gray-1000` with `background-100` text. Kiroween does not add a pumpkin accent.

#### 8.7.3 Typography

**Geist Sans** sets headings, labels, body copy, controls, tables, and figures. **Geist Mono** sets code, URLs in detail views, timestamps, IDs, and command text. No other family is loaded. Typography roles are the official `heading-*`, `button-*`, `label-*`, and `copy-*` tokens; raw `font-size`, `line-height`, `letter-spacing`, and `font-weight` values may appear only inside the token package and named utility definitions.

| Role | Size / line / weight | Use |
|---|---|---|
| `heading-32` | 32 / 40 / 600 | Page-defining title, used once per view |
| `heading-24` | 24 / 32 / 600 | Major section headings |
| `heading-20` | 20 / 26 / 600 | Panel and dialog titles |
| `heading-16` | 16 / 24 / 600 | List-group and form-section titles |
| `copy-16` | 16 / 24 / 400 | Primary reading text and empty-state guidance |
| `copy-14` | 14 / 20 / 400 | Default table and form copy |
| `label-14` | 14 / 20 / 400 | Navigation, form labels, table headers |
| `label-13` | 13 / 16 / 400 | Secondary metadata |
| `label-12-mono` | 12 / 16 / 400 | Timestamps, IDs, counts in dense rows |

Use tabular numerals for counts, dates, and figures. Do not use Geist Mono for prose.

#### 8.7.4 Spacing, shape, and elevation

- Spacing scale: `4, 8, 12, 16, 24, 32, 40, 64, 96`. Rhythm: 8 inside a group, 16 between groups, 32 to 40 between sections.
- Radii: `6px` everyday surfaces and controls, `12px` menus and dialogs, `16px` fullscreen surfaces, `9999px` only for pills, avatars, and circular controls. One radius family per view.
- Elevation: raised cards use the documented light or dark shadow; menus and modals use the documented layered shadows. Hierarchy comes from surface steps and borders first, not from floating-card shadows.
- Focus: two-layer ring, 2px surface gap plus 2px `blue-700` (light) or `blue-900` (dark). Every interactive element gets it at `:focus-visible`; never remove an outline without a replacement.
- Breakpoints: `401`, `601`, `961`, `1200`, `1400`. The app shell uses a 248px sidebar at `961px` and above, a compact rail from `601px`, and a top bar with a menu below `601px`.

#### 8.7.5 Kiroween identity

The Frankenstein reference is one motif, not a skin:

- A 1px dashed seam from `border` tokens separates the sidebar brand block from navigation and appears once in empty states.
- The AstralSync mark is a small geometric stitch: two offset bars joined by a single thread line, drawn in `currentColor` with no gradient or glow.
- Copy stays plain. Themed language is limited to the submission video; the interface uses none.
- No pumpkins, bones, blood, slime, test tubes, serif fonts, textures, or custom accent colors.

#### 8.7.6 Component mapping

| Need | Geist reference | Implementation |
|---|---|---|
| Primary action | Button, primary | Solid `gray-1000`, 40px, `button-14`, 6px radius |
| Secondary action | Button, secondary | `background-100`, `gray-alpha-400` border |
| Low-emphasis action | Button, tertiary | Transparent, `gray-1000` text |
| Destructive action | Button, error | `red-800`, white text, typed confirmation for bulk delete |
| Search and filters | Input, Select, Toggle | Native controls styled by shared primitives |
| Navigation | Tabs / sidebar | Semantic `<nav>` with `aria-current="page"` |
| Bookmark list | Table / Entity | Semantic table or definition list, full-width, tight rows |
| Tags | Badge / Pill | Rectangular badge for manual tags, outlined `AI` badge for machine tags |
| Device status | Status Dot + text | Dot plus explicit `Online` or `Last seen` text |
| Pairing code | Modal | Focus trap, initial focus, Escape, restored focus |
| Feedback | Toast | `aria-live="polite"`, names the changed object, no “successfully” |
| Empty state | Empty state composition | One sentence plus the first action, no illustration |
| Loading | Skeleton | Preserve row height; no shimmer loop longer than the load |

#### 8.7.7 Screen composition

- The first viewport is the working library, not a marketing hero. Sidebar, search, view title, primary action, and the bookmark table or an honest empty state are visible without scrolling.
- Bookmarks use a full-width table with a folder rail on the left. History and tabs use a timeline or grouped list, not a card grid. Devices use rows with status and last-seen text.
- Avoid nested cards. A detail panel is a separate surface at `12px` radius, not a card inside a card.
- The page has one primary action. Secondary actions sit in a menu or toolbar.
- Empty states occupy the content area with one action. They do not fake rows.
- Dense views keep 14px copy and 32px rows; reading views use 16px copy.

#### 8.7.8 Accessibility and states

- WCAG 2.2 AA: body text 4.5:1, large text 3:1, focus visible, 24px minimum target on desktop and 44px on touch.
- Semantic landmarks, one `h1`, ordered headings, skip link, table captions, and `<label>` on every control.
- Dialogs and sheets trap focus, close on Escape, and restore focus to the trigger.
- Mutations that change a row show a pending state and roll back visibly on failure.
- Every list has loading, empty, error, no-results, and stale-data states.
- No motion loops. Reduced motion drops transitions and scrolling behavior.
- UI copy follows Geist voice: Title Case for labels and actions, sentence case for body and toasts, no exclamation marks, no “successfully”, errors state what happened and what to do next.

#### 8.7.9 Verification

The design is not accepted from code inspection alone. The production build is exercised in Chromium with Playwright at desktop and mobile viewports, and the shared states and keyboard behavior are audited. The audit record is `docs/browser-matrix.md` plus the screenshots in `docs/screenshots/`. A failed check is fixed or listed as a blocker; it is not claimed as passed.

## 9. AI Design

### 9.1 Provider Abstraction

```go
type Embedder interface {
    Embed(ctx context.Context, inputs []string) ([][]float32, error)
    Model() string
    Dimensions() int
}

type Tagger interface {
    Tag(ctx context.Context, input TagInput) ([]string, error)
    Model() string
}

type Provider interface {
    Embedder
    Tagger
    Name() string
}
```

- OpenAI-compatible HTTP provider is the first implementation.
- Config: `AI_BASE_URL`, `AI_API_KEY`, `AI_EMBED_MODEL`, `AI_CHAT_MODEL`, `AI_DAILY_REQUEST_LIMIT`, `AI_DAILY_TOKEN_LIMIT`.
- If config is absent or `AI_ENABLED=false`, the server reports `ai: disabled` and never makes external calls.
- API keys are server-only. The dashboard receives only status, consent state, and aggregate usage.

### 9.2 Jobs and Pipeline

```mermaid
flowchart LR
    Mutation[Bookmark/History mutation] --> Enqueue[Enqueue ai_jobs]
    Enqueue --> Worker[Worker pool]
    Worker --> Hash{Content hash changed?}
    Hash -- no --> Done[Mark done]
    Hash -- yes --> Embed[Embed metadata]
    Embed --> Store[Store vector BLOB]
    Worker --> Tag[Auto-tag bookmarks]
    Tag --> Merge[Merge AI tags, preserve manual]
    Store --> Search[Hybrid search]
    Merge --> Search
```

- Jobs are idempotent; `UNIQUE(owner, entity_type, entity_id, kind)` prevents duplicates.
- Retries use exponential backoff (1m, 5m, 30m, 2h), max 5 attempts, then `dead`.
- A content hash over title + URL + description prevents re-embedding unchanged records.
- History embedding is limited to the retention window and is deleted when the event expires.
- Tag prompt returns JSON only: `{"tags":["..."]}`. Server normalizes lowercase, trims, dedupes, caps at 5 tags and 32 chars, and rejects tags containing control characters.
- AI tagging is post-commit; failure never changes bookmark state.

### 9.3 Hybrid Search

1. Parse the query; if empty, return recent items.
2. Keyword candidates: FTS5 `MATCH` with escaped tokens, top 50, BM25 rank.
3. Semantic candidates: embed query (cache by normalized query), cosine similarity over stored vectors for bookmarks + history, top 50.
4. Merge by entity ID; normalize scores; rank `0.45 * keyword + 0.55 * semantic` when both exist.
5. Apply type/device/date filters after candidate retrieval.
6. Return snippets and matched fields; never expose raw vectors.
7. If embedding fails, return keyword results with `degraded: true`.

For 10,000 embeddings, brute-force cosine in Go is acceptable. If the deployment grows beyond 50,000, introduce `sqlite-vec` behind the same interface; the API contract remains unchanged.

### 9.4 Privacy and Cost Controls

- AI consent is stored in `settings`; default false.
- Only title, URL, description, and tags are sent. History embeddings use title + URL only.
- Daily caps are enforced before enqueue and again before each provider call.
- `ai_usage` records aggregate requests/tokens, never prompt text.
- Disabling AI stops jobs and can delete embeddings; bookmarks/history remain.
- Provider errors are logged as status codes and request IDs, not payloads.

## 10. Security and Privacy

### 10.1 Threat Model

| Asset | Adversary | Mitigation |
|---|---|---|
| Bookmark/history metadata | Network attacker | TLS, secure cookies, HSTS at proxy |
| Device API key | Malicious website / XSS | Bearer header only, no URL params, no third-party scripts (an app-wide CSP is target, not built) |
| Owner session | CSRF/XSS | HttpOnly cookie, SameSite, CSRF token, output escaping |
| Pairing code | Guessing | Target: 8-char random, rate limited. Delivered: 6 digits, 10-minute TTL, one-time, wrong codes limited per address and in total (see `docs/security.md`) |
| SQLite file | Local compromise | OS file permissions, volume access control, backups encrypted at rest by operator |
| AI metadata | Provider | Explicit consent, minimal fields, disable/delete option |
| Logs | Accidental disclosure | Redaction, no URLs/queries/bodies by default |

### 10.2 Authentication Details

- Owner credentials: email and password from env; bcrypt hash stored in `owners`; exchanged for a session.
- Login throttling: in-memory counters of failed sign-ins, 5 per client address and 20 per email within 15 minutes, then `429` with `Retry-After`. Behind a reverse proxy, `ASTRALSYNC_TRUST_PROXY=true` makes the client address the last `X-Forwarded-For` entry; otherwise the header is ignored. A restart clears the counters.
- Session token: 32 random bytes, base64url, stored as SHA-256 hash; cookie value never logged.
- CSRF token: 32 random bytes, returned by `/v1/auth/me`, required on cookie-authenticated non-GET requests.
- Device key: `st_` prefix + 32 random bytes; stored as a SHA-256 hash (delivered; Argon2id was the original target and is unnecessary for a 256-bit random key); prefix stored for display.
- Pairing code: delivered as 6 random digits, stored in plain text for its 10-minute life, single use, with wrong codes limited per address and in total. Target: Crockford base32, 8 characters, hashed at rest.
- Rate limits are in-memory per process; document that a multi-replica deployment needs a shared limiter.

### 10.3 Input and Output Safety

- URL validation: parse, require `http`/`https`, reject credentials in URL? Allow but display safely; cap length.
- Normalize URL for dedupe: lowercase scheme/host, remove default ports, strip fragment, preserve path/query, sort? Do not sort query to avoid changing semantics.
- SQL: parameterized queries only; no string interpolation into FTS `MATCH` without escaping.
- HTML: React escapes by default; any rich text is disallowed. CSP (target, not built; R13.6 deferred): `default-src 'self'`, images from `'self'` and `data:`. Delivered: only cached cover and icon responses carry a sandbox CSP.
- File uploads: none in MVP.
- Server-side fetching (delivered, replacing the original "no fetch" plan): the
  server requests saved pages and their cover and icon images, including private
  addresses, with time, size and redirect limits. Only the owner and paired
  devices can trigger it. See `docs/security.md`.
- Open redirects: `/share` redirect only to known internal paths.

### 10.4 Data Controls

Not built (R13.11 deferred), except device revocation and the README statement
that the server can read stored metadata:

- Export: JSON containing bookmarks, folders, tags, history metadata, devices (no API keys or session tokens).
- Delete all: transactional deletion of owner-scoped rows, then `VACUUM` outside the request path; API key/session invalidation.
- Revoke device: immediate key rejection; optional purge of that device's history/tabs.
- Retention settings are visible and enforced by maintenance.
- README states clearly: “The server can read your metadata; E2EE is not provided.”

## 11. Deployment and Operations

### 11.1 Build Pipeline

```text
web: npm ci && npm run build          -> web/dist
server: copy web/dist -> server/internal/webui/dist
        go build -trimpath -ldflags="-s -w" ./cmd/astralsync
image:  gcr.io/distroless/static-debian12:nonroot
```

The Dockerfile uses three stages: Node build, Go build, distroless runtime. `web/dist` must contain at least a placeholder so `go:embed` works in a clean checkout; the release build always replaces it.

### 11.2 Configuration

| Variable | Required | Default | Notes |
|---|---|---|---|
| `ASTRALSYNC_ADDR` | no | `:8080` | Listen address |
| `ASTRALSYNC_DB_PATH` | no | `/data/astralsync.db` | SQLite path |
| `ASTRALSYNC_PUBLIC_URL` | yes in prod | — | Used for cookies/CORS |
| `ASTRALSYNC_OWNER_EMAIL` | yes | — | Owner sign-in; applied on every start |
| `ASTRALSYNC_OWNER_PASSWORD` | yes | — | At least 8 characters; hashed with bcrypt on every start |
| `ASTRALSYNC_MEDIA_DIR` | no | `<db dir>/media` | Cached covers and icons |
| `ASTRALSYNC_TRUST_PROXY` | no | `false` | Trust `X-Forwarded-For` only behind proxy |
| `ASTRALSYNC_LOG_LEVEL` | no | `info` | `debug`, `info`, `warn` or `error`; web files and health checks log at `debug` |
| `ASTRALSYNC_HISTORY_RETENTION_DAYS` | no | `30` | 1–365 |
| `ASTRALSYNC_TAB_TTL_SECONDS` | no | `120` | Active tab TTL |
| `ASTRALSYNC_TOMBSTONE_DAYS` | no | `30` | Tombstone retention |
| `ASTRALSYNC_AI_ENABLED` | no | `false` | Master switch |
| `ASTRALSYNC_AI_BASE_URL` | no | — | OpenAI-compatible base |
| `ASTRALSYNC_AI_API_KEY` | no | — | Server-only |
| `ASTRALSYNC_AI_EMBED_MODEL` | no | — | Example: `text-embedding-3-small` |
| `ASTRALSYNC_AI_CHAT_MODEL` | no | — | Example: a small chat model |
| `ASTRALSYNC_AI_DAILY_REQUEST_LIMIT` | no | `500` | Cost guard |
| `ASTRALSYNC_AI_DAILY_TOKEN_LIMIT` | no | `200000` | Cost guard |

### 11.3 Docker Compose

```yaml
services:
  astralsync:
    image: ghcr.io/<owner>/astralsync:latest
    ports: ["8080:8080"]
    env_file: .env
    volumes:
      - astralsync-data:/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "/astralsync", "healthcheck"]
      interval: 30s
      timeout: 3s
      retries: 3
volumes:
  astralsync-data:
```

A Caddy/Traefik example terminates TLS and forwards to `:8080`. Backups use `sqlite3 /data/astralsync.db ".backup '/backups/astralsync-$(date +%F).db'"` or `VACUUM INTO`.

### 11.4 Observability

- Structured logs (slog text format) on stdout, one line per request: time, level (by status), method, path, status, duration_ms, bytes, auth kind, device id and name (never the key), per-endpoint counts, request_id (equal to `error.requestId`), and for 4xx/5xx the client address, origin, error code and the reason authentication failed. No URLs, titles, query strings or bodies.
- `/v1/status` (owner) returns DB size, WAL size, pending AI jobs, last maintenance, active devices, queue counts.
- Optional Prometheus metrics can be added without changing the API; MVP can expose a text summary.
- Health checks: `/healthz` always if process alive; `/readyz` pings DB with a 1s timeout.

### 11.5 Reference Footprint and Demo Deployment

A reference deployment with 10,000 bookmarks and 100,000 history events is expected to fit in **1 vCPU, 512 MiB RAM, and 1–2 GiB disk**, excluding AI provider usage. SQLite WAL may temporarily double disk usage during a large delete; the operator should leave headroom. This is a documented expectation, not a hard limit.

- Public demo runs one container + Caddy with seeded data and demo credentials supplied to judges.
- Demo disables destructive “delete all data” or protects it behind a separate confirmation step.
- Demo AI can be enabled with a hard daily cap; otherwise semantic mode shows the keyword fallback.
- The 3-minute video records: desktop bookmark creation → dashboard appearance → Android share → desktop bookmark → history promote → semantic search.

## 12. Testing Strategy

### 12.1 Test Pyramid

| Layer | Tooling | Coverage |
|---|---|---|
| Go unit | `go test`, table-driven | auth, validation, normalization, ranking, retention |
| Go integration | `httptest` + temp SQLite | API contracts, migrations, transactions, rate limits |
| Go property-based | `pgregory.net/rapid` | sync invariants, idempotency, cursors |
| Extension unit | Vitest + fake browser adapter | queue, apply order, loop suppression, capability detection |
| Extension property | `fast-check` | reconciliation convergence, no duplicate links |
| Web unit | Vitest + Testing Library | components, form validation, query invalidation |
| E2E | Playwright | login, CRUD, promote, share, search, installability |
| Browser manual | Chrome, Edge, Brave, Firefox, Firefox Android | native bookmark/history/tabs behavior |
| Accessibility | axe + manual keyboard | WCAG 2.2 AA |
| Performance | Go benchmarks, Lighthouse | API latency, PWA installability |

### 12.2 Property-Based Test Properties

| ID | Property |
|---|---|
| P1 | Applying the same push operation twice produces the same server state and no duplicate bookmark. |
| P2 | Pull batches are contiguous: for any cursor, concatenating pages yields a strictly increasing sequence with no gaps. |
| P3 | Snapshot at cursor C followed by deltas from C converges to the same state as a snapshot at the later cursor. |
| P4 | A delete tombstone is never converted back into a live bookmark by an offline device replay. |
| P5 | Promoting the same source twice returns the same bookmark ID and `created=false` on the second call. |
| P6 | Native-link mapping is a bijection per device and entity type. |
| P7 | A device key for owner A cannot read or mutate owner B data (even if multi-user is added later). |
| P8 | Search never returns tombstoned or expired entities. |
| P9 | Folder apply order never creates a child before its parent. |
| P10 | Retrying a share or promotion after a timeout yields at most one bookmark. |

### 12.3 Test Fixtures

- Golden JSON fixtures for push/pull/snapshot; shared by Go contract tests and extension tests.
- A temporary SQLite database per integration test, migrated from scratch.
- A fake clock for retention/TTL tests.
- A fake AI provider with deterministic embeddings and failure modes.
- A browser adapter simulator that can inject create/update/delete/move events and duplicate events.

### 12.4 CI

- `server`: `go vet`, `go test -race ./...`, build.
- `web`: typecheck, lint, unit tests, build, Lighthouse CI (optional).
- `extension`: typecheck, lint, unit tests, `wxt build -b chrome`, `wxt build -b firefox`.
- `e2e`: Docker compose up, seed, Playwright Chromium; Firefox/Firefox Android manual matrix documented.
- License and secret scanning.

## 13. Kiro Workflow

### 13.1 Spec-Driven Development

- This spec is the source of truth. No implementation task starts before its requirement and design section exist.
- Tasks are executed in milestone order; each task references requirement IDs.
- Changes discovered during implementation update the spec first, then the task.
- The repository keeps `.kiro/specs/astral-sync/` and `.kiro/steering/` committed.

### 13.2 Steering Documents

| File | Content |
|---|---|
| `.kiro/steering/product.md` | Product scope, two data planes, demo path, non-goals, browser limitations |
| `.kiro/steering/tech.md` | Go/SQLite conventions, WXT patterns, React/Tailwind rules, API/error conventions |
| `.kiro/steering/structure.md` | Monorepo ownership, file layout, naming, where new code belongs |

### 13.3 Hooks

At least one useful hook is committed, for example:

- **On save of Go files:** run `gofmt` and the package’s `go test`.
- **Before task completion:** run `go vet ./...` and `npm run typecheck` in the touched workspace.
- **On spec change:** run a Markdown link/structure check and remind the agent to update traceability.

Hooks must not print secrets or run destructive commands. `.kiro/hooks/README.md` lists the hooks; their impact is described in the Devpost write-up.

### 13.4 Property-Based Testing and Evidence

- PBT is used for sync convergence, idempotency, cursor ordering, and promotion dedupe.
- CI logs and a short README section show a failing property caught during development (if available) and the fix.
- This directly addresses the Kiroween judging criterion for technological implementation.

### 13.5 MCP, Kiro Powers, and Custom Agents (Optional, Disclosed)

- If used, MCP browser automation can verify extension flows; custom agents can review migrations or accessibility.
- Evaluate relevant Kiro powers (for example, testing or Go workflow bundles) and record which, if any, materially changed the build. Do not claim unused powers.
- Any use must be documented honestly in the submission write-up; no claim of tools that were not used.

## 14. Kiroween Compliance and Demo

### 14.1 Submission Checklist

- Public GitHub repository, Apache-2.0 license visible in About.
- `.kiro/` at root, not ignored, containing this spec, steering, and hooks.
- English README; the description and Kiro write-up go in the Devpost form.
- Working hosted demo or one-command local demo with credentials.
- YouTube video under 3 minutes, public, no unlicensed music/trademarks.
- Category: **Frankenstein**.
- Kiro usage write-up: specs, steering, hooks, task execution, PBT, and powers/MCP/custom agents if used.
- Third-party disclosures and pre-existing code disclosure (none expected).
- Submission before December 4, 2026, 2:00 pm PT.

### 14.2 Three-Minute Demo Script

| Time | Beat | What is shown |
|---|---|---|
| 0:00–0:20 | Problem | Browser silos; bookmarks/history/tabs trapped per browser |
| 0:20–0:45 | Architecture | One server, extension, PWA; “stitched” visual |
| 0:45–1:20 | Two-way bookmarks | Create on Chrome → dashboard → Firefox bookmarks bar |
| 1:20–1:50 | History + tabs | Cross-device timeline; open tab on Firefox Android |
| 1:50–2:20 | Promote | Click Promote → bookmark appears on all desktops |
| 2:20–2:40 | Android share | Share URL to PWA → desktop bookmark |
| 2:40–2:55 | AI search | Natural-language query over bookmarks/history |
| 2:55–3:00 | Close | Open source, self-hosted, Kiro spec-driven |

## 15. Requirement Traceability

| Requirement | Design sections | Key tests / evidence |
|---|---|---|
| R1 | 3, 11 | Docker smoke, migration test, health check |
| R2 | 5, 7.8, 10 | auth integration, pairing e2e, revocation test |
| R3 | 4, 5, 8.2 | schema tests, validation, CRUD e2e |
| R4 | 6, 7 | sync integration, P1–P3, P6, P9 |
| R5 | 6.6–6.7 | P4, stale cursor test, conflict test |
| R6 | 4.3, 7.6, 8.2 | ingest dedupe, retention test, search e2e |
| R7 | 4.3, 7.7, 8.2 | snapshot replace, TTL test, capability matrix |
| R8 | 5.6, 6.2, 8.2 | P5, P10, promote e2e |
| R9 | 8.1–8.3, 8.7 | dashboard e2e, accessibility, empty/error states |
| R10 | 8.4–8.6 | manifest audit, share e2e, offline queue test |
| R11 | 9 | AI unit, fallback test, privacy test, P8 |
| R12 | 7.2–7.10 | build matrix, capability detection, manual browser tests |
| R13 | 10 | security tests, log redaction, export/delete |
| R14 | 6, 9, 11 | benchmarks, P1–P10, load smoke |
| R15 | 8.7 | axe, contrast, keyboard, 360px, reduced motion |
| R16 | 13, 14 | repo audit, `.kiro` check, video, submission checklist |
| R17 | Addendum 2026-11-23 | `api/folders_test.go`, `changes_test.go`, `ops_test.go`, `cleanup_test.go`; extension `sync/*.test.ts` incl. convergence; `scripts/e2e-*.mjs` |
| R18 | Addendum 2026-11-24 | extension `save`, `menu`, `omnibox`, `saveTabs` tests; `scripts/e2e-extension-capture.mjs` |
| R19 | Addendum 2026-11-28 | `transfer/*_test.go` (every format, hostile input, round trip), `store/import_test.go`, `api/transfer_test.go`; web `ImportExport.test.tsx`; extension `importer.test.ts`; `scripts/e2e-import-export.mjs`, `scripts/e2e-extension-import.mjs` |

## 16. Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Firefox Android lacks bookmark/tabs APIs | Medium | Medium | Capability detection; show PWA share path; don’t promise parity |
| MV3 service worker sleeps during demo | Medium | High | Alarms + durable queue + “Sync now” button; pre-warm before demo |
| Bookmark root mapping differs by browser | High | Medium | Canonical roots + per-device root links; test Chrome/Firefox trees |
| Sync loops duplicate bookmarks | Medium | High | Suppression set + content hash + idempotent ops; P1/P6 |
| SQLite write contention | Low | Medium | Single writer, `BEGIN IMMEDIATE`, busy timeout, short transactions |
| AI provider unavailable during demo | Medium | Medium | Precompute embeddings; keyword fallback; feature flag |
| PWA share POST unavailable offline | Medium | Medium | Service worker queue + clear pending state |
| Timebox overrun | Medium | High | Must-ship path in tasks; cut AI depth and Firefox Android parity first |
| Judges cannot test self-hosted app | Medium | High | Hosted demo + Docker compose + seeded credentials |
| Privacy claim overreach | Medium | High | Explicit no-E2EE statement; AI consent and minimal fields |

## Addendum 2026-11-22: library, media cache, mobile shell

- `bookmarks` gained `description`, `cover_url`/`favicon_url` (remote source, never
  returned), `cover_mime`/`favicon_mime` (a cached copy exists) and
  `meta_checked_at` (the metadata pipeline has run; also versions image URLs).
- Page metadata comes from a tokenizer-based parser: og/twitter tags (read from
  `property` or `name`), JSON-LD, `image_src`, then the first content-sized image.
  Bot-check pages are discarded.
- Cover and icon bytes are downloaded, verified by content, stored in the media
  directory and served by `GET /api/bookmarks/{id}/cover|favicon`. A startup
  backfill processes bookmarks with an empty `meta_checked_at`.
- Library views: table, list, card, and grid with a 2 to 8 column slider. On a
  phone the table becomes a list and the slider is hidden.
- Row actions live behind one "⋯" button in every view: a popover on a pointer
  device (keyboard navigable, portalled so tables cannot clip it, follows its
  button while the page scrolls) and a bottom sheet on a phone. Deleting a
  bookmark, one or many, always asks first.
- Touch gestures: on a phone, list rows swipe right to edit and left to open the
  delete confirmation (never an immediate delete); swipes that start at a screen
  edge are left to the system back gesture. Pulling down from the top of the page
  refetches the active queries and replaces the browser's own pull-to-reload.
  Both are shortcuts; every action remains in the "⋯" menu.
- Bulk select is available in every view, with Select all and a confirmation
  before deleting.
- At 960px and below the shell uses a bottom tab bar (Home, Library, History,
  Tabs, More); the sidebar becomes the More drawer. Dialogs become bottom
  sheets at 640px and below. Safe-area insets, 44px touch targets and 16px form
  fields apply on touch screens. An unreachable server shows a retry screen
  instead of the sign-in page.

## Mobile (iOS grammar)

At 960px and below the shell borrows iOS interaction and layout grammar while
keeping the Geist look (tokens only, no iOS blue, no SF fonts). Desktop is
unchanged. Mobile rendering is chosen in JS with `useMediaQuery(MOBILE_SHELL_QUERY)`.

- The global top bar is hidden. Each screen has a `PageHeader` nav bar with
  leading/trailing slots, a large title, subtitle and a `search` slot; the
  compact title fades in once the large title scrolls out.
- The tab bar is Home, Library, History, Tabs, More. More is the `/more` route
  (Search, Devices, Settings, sync status). Re-tapping the active tab scrolls to top.
- Primitives: `NavBarButton`, `InsetList`/`InsetListRow`, `SegmentedControl`,
  `ActionMenu` with custom trigger and checked items, `.as-pressable` press feedback.
- Sheets drag down to dismiss (30% or a flick) and can use a Cancel / title /
  confirm header. Back closes a sheet or leaves select mode (`useTransientBack`).
- Library: View menu (sort and layout), Select mode with a bottom Delete toolbar,
  list as the default layout. History and Tabs: inset lists, swipe right to
  Promote. Devices: swipe left to revoke with confirmation. Settings: inset list
  with `/settings/:section` subpages. Search: Cancel button and recent searches
  (local only, max 8).
- `SwipeRow` takes `rightLabel`, `rightIcon`, `leftLabel`, `rightEnabled`, `leftEnabled`.
- `haptic()` is a guarded `navigator.vibrate` wrapper.

## Mobile iOS glass system (≤960px)

Styles live in `web/src/styles/ios/` (theme, shell, components, library,
ephemeral, home, settings, auth, glass, motion; motion loads last). Glass uses
`--material-glass-*` tokens with solid fallbacks. Navigation uses
`document.startViewTransition` via `PushLink`/`useTransitionNavigate`; springs
are CSS `linear()` curves. Desktop is unchanged.

### Light-mode glass (2026-11-23)

- Light `ios-backdrop-scrim` is a 40% white veil (was 72%); glass fills, edge and
  highlight were retuned in `tokens.json` so the blur and edge show on light.
  `ios-backdrop-fallback-top/bottom` is the no-cover backdrop gradient (cool gray
  in light, near-black in dark); `AmbientBackdrop` uses it for the status bar too.
- `web/src/styles/glassContrast.test.ts` fails if text on any glass fill falls
  under 4.5:1 over the worst-case cover, or if glass is not visibly separated
  from the fallback backdrop. `glassFallback.test.ts` fails if a blurred selector
  has no `prefers-reduced-transparency` fallback.
- Empty panels, bulk bar, stats, bookmarklet well and pull-to-refresh badge now
  use the glass material on phones.
- Liquid glass (Chromium only): `GlassFilterDefs` builds one SVG filter per
  floating capsule (tab bar, search, navigation-bar buttons, select toolbar). Its
  `feImage` is a lens map from `lib/liquidGlassMap.ts` for that element's size and
  radius: a narrow rim (≤12px) shifts up to 16px inward, the middle is clear. The
  tab-bar map also stamps a second lens at the selected tab, because one
  backdrop-filtered element cannot see another (a separate pill lens either hid the
  icons or vanished). Tab bar fill is `--material-glass-clear` (30% white light /
  35% dark) with primary-colour labels; navigation-bar buttons keep thin glass
  (65%) because their text is tint blue. WebKit, Gecko, `as-glass-lite` and
  reduced transparency are never marked and keep the plain blur. No dependency.

### Desktop shell: full width, collapsible sidebar (2026-11-23)

- ≥961px: `.as-shell` and `.as-page` drop `--app-max`/`--content-max`, so the
  app fills the window. Pages with their own reading width (Settings) keep it.
- The sidebar hides off canvas like Faved's shadcn sidebar: a toggle at the left
  of the top bar (`aria-controls="app-sidebar"`, `aria-expanded`), Cmd/Ctrl+B,
  state in `localStorage` `as:sidebar` (`lib/sidebar.ts`). Collapsed, the column
  closes to 0, the sidebar is `inert` and hidden, and the brand mark shows in the
  top bar. 200ms transition, none for reduced motion. Phones are unchanged.

### Desktop search and filter chips (2026-11-23)

- One search field, in the top bar (`lib/pageSearch.ts`). On /bookmarks,
  /history and /tabs it filters the page through `?q=` as you type (200ms
  debounce, `replace`), with a page-specific placeholder; elsewhere Enter opens
  /search. The in-page search fields and the sidebar Search link are gone on
  desktop. Phones keep their in-page search bar; both edit the same `?q=`
  (`lib/useUrlQuery.ts`).
- `components/ui/FilterBar` is the row under the page title: chips
  (`aria-pressed`, arrow keys, sideways scroll with an edge fade) and controls.
  Bookmarks: folder chips with counts, then sort, layout, columns and Select.
  History: device chips and a time range (`?device`, `?range` = today/7d/30d).
  Tabs: device chips and "Active only" (`?active=1`). Filters are pure functions
  in `lib/ephemeralFilters.ts`. The folder rail and summary rails are removed on
  desktop; phones keep the glass folder chips.
- Sidebar dividers are 1px solid `--color-border` (steering updated).

### Desktop density and dropdowns (2026-11-23)

- ≥961px overrides `--control-height-sm/md/lg` to 28/32/36px and control labels
  to 13px: toolbar controls (chips, dropdowns, layout toggle, Select, row "⋯",
  Promote) 28px; page CTA and top-bar search 32px; dialog and sign-in forms
  36px/14px. Phones keep their iOS 44px targets.
- Sort (Bookmarks) and time range (History) use `ActionMenu` with
  `trigger.kind="dropdown"` instead of a native `<select>`: Geist popover,
  check on the current choice, arrow keys and Escape.

### Desktop typography (2026-11-23)

- Weights are tokens: `--font-weight-regular/medium/semibold` (400/500/600 in
  semantic.css). ≥961px shifts them to 300/400/500 (owner decision): body 300,
  row titles, buttons, table headers and active nav 400, page and section
  titles, stats and the wordmark 500. Geist Sans 300 and Mono 300 are bundled
  from the existing @fontsource packages; `font-synthesis-weight: none` stays.
- Scale on desktop: page title 28/36 (-0.6px), section title 14/20, nav 13px at
  32px rows, "Saved" and folder columns wide enough not to wrap or clip.
- Phones keep the iOS weights (ios/*.css literals).

### Desktop motion and finish (2026-11-23)

- Sliding selection pill (`lib/useSlidingIndicator.ts`): one element per group
  measured from the active item, moved with `transform` over `--duration-slide`
  (360ms) on `--as-spring-snappy`. Used by filter chips (inside the scroller),
  the layout toggle and the sidebar nav. First placement does not animate.
- Layout morph (`lib/layoutMorph.ts`): layout changes and entering/leaving
  select mode run in `document.startViewTransition` on desktop only. Elements
  carry `data-vt`; names are applied only during the morph and only near the
  viewport (`html[data-morph]`). Text uses `view-transition-class: bm-text`
  (no stretching), checkboxes `bm-check` (slide in/out). `--duration-morph`
  320ms on `--as-ease-nav`. No API or phone: instant. Reduced motion: no
  movement, 150ms cross-fade.
- Select mode: row/card background transitions, bulk bar rises in.
- Finish: row "⋯" at 45% until hover/focus; sticky table header under the top
  bar at ≥1200px (`overflow-x: clip`); "/" focuses the top-bar search and
  Escape clears then blurs (`lib/searchShortcut.ts`, keycap hint); counts
  cross-fade (`AnimatedCount`); loading shimmer (none under reduced motion);
  folder badges are neutral with a dot (Stash uses `--color-info`); cards and
  tiles get a stronger border and a 2% cover zoom on hover, no shadow.
- Follow-up: desktop filter chips are outline-only (transparent fill) so the
  sliding pill stays whole as it passes under other chips; the label colour
  transitions on the same spring. Grid column changes morph too: the slider
  value updates at once, the grid columns change inside `runMorph(…, { queue:
  true })`, and changes made during a running morph collapse into one follow-up.

### Interaction patterns after DesignBookmark Motion (2026-11-23)

Patterns only; no code or dependency was copied. All are token-based, animate
transform/opacity, and fall back to fades under reduced motion.

- Command palette (`components/app/CommandPalette.tsx`, `lib/commandPalette.ts`):
  Cmd/Ctrl+K on desktop. Combobox + listbox, groups Go to / Actions / Bookmarks,
  ranking prefix > word start > substring > hint/keywords. Actions: add bookmark,
  pair a browser, switch theme, toggle sidebar. Enter runs, Escape closes and
  restores focus. Panel rises on the snappy spring.
- Spring popover (`ActionMenu`): grows from the trigger (`transform-origin` at the
  button, up or down), items stagger 15ms, closes with a 120ms shrink while kept
  mounted and `inert`.
- `CopyButton`: icon turns into a check and the label rolls to "Copied" without
  changing width; polite live region. Used for the bookmarklet, iOS template and
  pairing code.
- `StatusButton`: idle → spinner → drawn check in one cell, `aria-busy` while
  pending. Add bookmark closes 650ms after the check; Promote rows flash success
  for 1.6s (`lib/useFlash.ts`).
- Tag editor: chips pop in on the bouncy spring, shrink out before removal, the
  rest glide (FLIP, `lib/useFlip.ts`); a duplicate nudges the existing chip.
- `RollingNumber`: Overview stats roll per digit (odometer) from 0 after the
  loading placeholder; digits keyed from the right; screen readers get the value.
- `.as-switch` (design-tokens): native checkbox with `role="switch"`, spring thumb
  that stretches while pressed. Tabs "Active only" and the extension's three sync
  scopes. New token `--ease-spring` (the web app maps it to `--as-spring-snappy`).

## Addendum 2026-11-23: full two-way bookmark sync (R17)

Supersedes the snapshot-only sync for the bookmark tree. Inspired by Floccus;
independently implemented.

### Server

- `sync_changes` records every folder and bookmark mutation (`upsert` or
  `delete`, with `version`). A folder or bookmark delete sets `deleted_at` and
  writes a tombstone entry. Tombstones are kept 90 days; startup cleanup is
  idempotent.
- `GET /api/sync/changes?since=N` returns the changes after `N` (capped), the
  next cursor and `hasMore`. A cursor older than the retained window returns
  `410 cursor_expired`.
- `POST /api/sync/ops` (device bearer) applies a batch in one transaction.
  Operations: `createFolder`, `updateFolder` (rename and move), `deleteFolder`,
  `createBookmark`, `updateBookmark` (title, url, move), `deleteBookmark` and
  `reorder` (the new order of one folder's children). Each carries `clientOpId`
  and, for a change to an existing item, `baseVersion`. `parentRef`/`folderRef`
  name an earlier `createFolder` of the same batch, so a tree goes up in one call.
  Each operation has its own status: `applied`, `merged` (a create matched an
  existing item), `conflict`, `rejected` (a rule) or `gone`. Results are stored
  per `(device, clientOpId)` for 7 days and replayed on retry.
  - A delete with a stale `baseVersion` is a `conflict`: the edit wins. A rename
    or move bumps a version; a change of position alone does not, so a reorder
    never blocks a delete elsewhere. Updates are last-writer-wins and carry
    `stale` when the base was old.
  - A create whose URL is live merges into that bookmark; a create whose name
    matches a sibling folder merges into that folder.
  - Folder deletes made by sync leave anything still inside the folder in Stash.
  - The guard refuses a whole batch (`409 deletion_guard`, with `details`) that
    would delete more than max(5, 20%) of the owner's bookmarks and custom
    folders, unless `confirm` is true. Replayed deletes do not count.
- Folder CRUD under `/api/folders`: no loops, depth ≤ 8, unique name per parent,
  system folders cannot be deleted or moved. Deleting a folder, from the web or
  through sync, moves what is still inside it to Stash; `?cascade=true` deletes
  the contents and is opt-in through the API.
- `GET /api/bookmarks/deleted` and `POST /api/bookmarks/{id}/restore`.

### Extension engine (`extension/src/lib/sync/`)

Pure modules behind adapter interfaces, tested without a browser:

1. **Tree model** and **scanner**: local tree under the root, server tree from
   the feed, and the cache (the tree after the last successful run).
2. **Mappings**: browser ID to server ID, persisted with the cache.
3. **Three-way diff**: an item in the cache but not in the local tree was deleted
   locally; an item in the cache but not on the server was deleted remotely;
   edits and moves are detected against the cache.
4. **Plan**: create, update, move, delete, reorder per side, with parents before
   children and deletes last.
5. **Failsafe** on the plan, then **execute**: server ops in idempotent batches,
   local browser writes through a guard that refuses any node outside the root.
6. **Persist** the cache and mappings only after the server accepted the
   operations, so they never run ahead of the server. A persisted run state lets
   an interrupted run resume.

The extension's own browser writes are tracked by ID, not by a time window, and a
run waits until pending local events have settled. Strategies: `merge`,
`upload-only`, `download-only`; push once and pull once are one-off overrides.
Notify-only plans and stops before the failsafe.

Limits: the bookmark API has no transactions or compare-and-set, so intermediate
states are possible; the design aims at eventual consistency, and Recently
deleted is the safety net. Firefox bookmark IDs can change when Firefox Sync is
also used; this is documented as a limitation.

### Failsafe and review (2026-11-23)

- The engine counts deletions (both directions) and additions (both directions)
  of the planned run. Above max(5, 20% of the synced items, system folders not
  counted) it stops before writing anything and reports `FailsafeError`.
- Skipped on a first run, on a run the owner approved (`confirmDeletes`, which
  also passes `confirm` to the vault), and on a run that continues an interrupted
  one: a run marker (with the run's deletion and addition counts) is stored
  before the first write and cleared after the state is saved. A marker younger
  than 30 minutes means "resume", and the resumed run may delete or add up to the
  marker's counts without asking; anything beyond that is reviewed again. (Found
  by an independent audit: without the counts, a mass deletion made in the
  dashboard after an interruption would have reached the browser unasked.) The
  vault's guard still applies to a resumed run and turns into the same review.
- The extension stores the review (`astralsync:bookmark-review`, counts only).
  Apply once approves the next run. Cancel writes nothing and pauses automatic
  bookmark sync until the owner presses Sync now, which looks again.
- Each browser reviews for itself: a mass deletion approved in one browser is
  reviewed again in the next one before it removes anything there.

## Addendum 2026-11-24: quick capture, right-click, omnibox (R18)

Extension only; the server is unchanged. A device key already reaches
`/api/bookmarks`, `/api/folders`, `/api/history`, `/api/tabs` and the promote
routes. "Already saved" compares the normalized URL (`sync/url.ts`, mirror of
`model.NormalizeURL`) with the results of `GET /api/bookmarks?q=<url>`, so no
server filter is needed. Save all tabs creates one folder and posts each tab to
`POST /api/bookmarks` (the vault dedupes), instead of a `sync/ops` batch: it
needs no operation IDs and reports saved and existing counts per tab.

- `src/lib/vault.ts`: `vaultFetch` with the device key, `VaultError` and fixed reason texts.
  `src/lib/save.ts`: `saveLink` returns `{status: "saved" | "exists" | "failed", code, message}`.
  Reason codes: `not_paired`, `unreachable`, `rejected_key`, `bad_url`, `not_found`, `server`.
  Messages never contain a URL or title.
- `src/lib/toast/`: `payload.ts` (words, `injectable`, `scopeToHost`), `view.ts` (the injected
  function: open Shadow DOM, `role="status"`, transform and opacity only, reduced motion
  respected), `show.ts` (inject, else popup, else tooltip), `lastSave.ts` (a result held for
  the popup).
- `src/lib/folderTree.ts` (nest, cap at 150 shallow-first, paths, name rules) and
  `folderCache.ts` (storage cache, rewritten only when the list changed).
- `src/lib/menu.ts` (pure menu spec, queued removeAll then create), `menuActions.ts`
  (what a click means), `picker.ts` (window arguments), `saved.ts` (already-saved lookup,
  tags, update), `saveTabs.ts` (plan, batch, summary), `recent.ts` (history, tabs, Promote),
  `omnibox.ts` (suggestions, escaping, Enter target).
- Background owns the context menu, the `commands` handler, the omnibox and the message
  handlers. `entrypoints/picker/`: small window with a searchable tree, the new-folder
  form and, in `mode=tabs`, the save-all-tabs confirmation.
- Firefox: `contextMenus` stays valid as an alias of `menus` (one permission, one call),
  `&` in folder names is doubled, MV2 `browserAction`; omnibox suggestions are plain text.
  Not yet run against a vault.

Test hooks: the keyboard shortcut, the native menu and the address bar cannot be
driven from a script, so the background answers `run-command`, `menu-click`,
`omnibox-suggest` and `omnibox-enter` with the same functions the browser events
call. The popup page accepts `?tab=<id>` so it can describe another tab when it is
opened in a tab.

## Addendum 2026-11-28: import and export (R19)

### Server

- New package `server/internal/transfer` (pure; no HTTP, no SQL). One file per
  format, each exposing `Detect([]byte) bool` and `Parse([]byte) (Tree, error)`.
  `Tree` is `{Folders, Bookmarks}`: folder path (`[]string`), URL, title, note,
  tags, `AddedAt`, so every parser feeds the same pipeline. `registry.go` holds the
  ordered list; detection tries the specific signatures first (Netscape doctype,
  `<xbel`, JSON keys such as `roots`/`collections`/`lists`, CSV header names) and
  the loose ones (`generic-csv`, `url-list`) last.
- HTML uses `golang.org/x/net/html` (already a dependency), XML uses
  `encoding/xml` with a strict decoder that has no entity map, CSV uses
  `encoding/csv`. No new module.
- `transfer.Plan(tree, existingURLs, opts)` normalises with `model.NormalizeURL`,
  drops non-http(s), dedupes, clamps depth, dates, titles and notes, and returns a
  `Plan` with counts and skip reasons. `Plan` is what the preview shows and what
  Apply writes.
- Store: `ApplyImport(ctx, plan, parentID)` in one transaction creates the import
  folder, the folder tree and bookmarks, writes `sync_changes` rows and the
  `imports` row. `UndoImport` reuses the existing tombstone path. Schema: table
  `imports`, column `bookmarks.import_id` and `folders.import_id` through
  `ensureColumn`. Existing databases migrate in place.
- API (`api/transfer.go`, registered under `/api` and `/v1`):
  `POST /import/preview` (the file itself is the request body; query `format` and `parentId` are optional; the handler extends its read deadline to two minutes for a slow phone),
  `POST /import` (`{previewId}`), `DELETE /import/{id}`, `GET /export`. Preview
  results live in a small in-memory map with a 15 minute expiry, capped at 4
  entries; a restart loses them and the client simply previews again. The upload
  is read through `http.MaxBytesReader`.
- Export writers live in `transfer` too and share one `Walk` over folders and
  bookmarks so the three formats list the same items in the same order.

### Web and PWA

- `web/src/pages/settings/ImportExport/` (one markup, `web:` and `pwa:` styles in
  `*.styles.ts`), using the shared `Modal` (a bottom sheet on the phone),
  `Select` and `Button`. Functions in `lib/api.ts`: `previewImport`,
  `applyImport`, `undoImport`, `exportUrl`. Upload uses `FormData` through the
  CSRF-aware helper. Export is a normal link to `/api/export` so the browser
  downloads it; the session cookie authenticates it.

### Extension

- Options gets a file input and the same preview and apply steps
  (`src/lib/importer.ts`, device key, fixed result texts that never echo the server's
  text or a file name). The popup's Sync tab only links to Options: a popup closes when
  the native file chooser opens. No
  `bookmarks` write is added; the sync engine is unchanged.

### Tests

- Go: one fixture per format (a real export where one exists, otherwise built from
  the app's documentation and marked as such in `testdata/README.md`), detection
  table, hostile input (`javascript:` links, a billion-laughs XML, 10 MB+ body,
  deep nesting, huge titles, invalid UTF-8), duplicate handling, transaction
  rollback, undo, change-feed rows, and round-trip for all three export formats.
- Web and extension: Vitest for the preview and result states; Playwright check
  at 390px and 1280px.

## Addendum 2026-11-29: Dashboard clarity (R20)

- **Kept state.** `Store.ListHistory` and `ListTabs` load the owner's live normalized addresses once (`bookmarkedAddresses`) and set `Bookmarked` per row, so the state comes from the vault, not from the click. The web marks the cached rows at once after a Keep (`lib/markKept.ts`) and the refetch replaces that with the server's answer.
- **Sync line.** `summarizeFleet` (`lib/syncStatus.ts`) reads the overview's devices (`sync.needsReview`, `sync.pending`, `online`, `lastSeenAt`) and returns one tone and one sentence. `useFleetStatus` feeds the top bar and sidebar; `summarizeSync` feeds the phone's Home. `ignored` is the count of items the browser leaves out on purpose (separators, non-http links, duplicates), so it is worded as skipped.
- **First paint.** `index.html` has a small inline style and a skeleton inside `#root`, using token variables; React replaces it. `AppShellSkeleton` has the same shape for the session check. `ErrorBoundary` wraps the routes and clears when the path changes.
- **Folders.** `foldersWithBookmarks` (flat pills) and `foldersWithContent` (tree: keeps a parent that only has content below it).
- **Purge.** `Store.PurgeDeletedBookmarks` deletes only rows with `deleted_at` set. The change feed already reports a missing row as a delete (`resolveChange`), so a browser that missed the deletion still gets it. The handler removes the cached images too.
- **Fit covers.** `CoverImage` measures the loaded image against its box (`lib/coverFit.ts`) and, when they differ by more than 12%, draws it with `object-contain` over a blurred copy.
- **Review.** `ReviewDialog` explains a held run and where to act. The review itself lives in the extension, which a web page cannot reach, so the dialog gives the steps instead of a link.
- **Errors.** `ErrorBoundary` shows the error name and message (no stack, no data) so a screenshot says what failed.

## Addendum 2026-11-29: Motion (R21)

- **Scale.** `--motion-*` in `packages/design-tokens/src/motion.css`, mirrored by `MOTION` in `web/src/lib/motion.ts` (`motion.test.ts` keeps them equal). The older `--duration-*` values and the springs (`SPRINGS`, `PLAYED`) are unchanged, so motion that existed keeps its timing. Web: tweens on `--ease-out`, 6px of travel. Phone: the springs, 8px of travel, the 0.96 press scale.
- **Route and rows.** `NavTransitionHost` plays `lib/pageEnter.ts` on a web route change (the first page of a visit does not animate) and starts `lib/rowAppear.ts` and `lib/scrollReveal.ts` for the page on both layouts. `rowAppear` animates `[data-appear]` rows that are on screen in the first 700ms, and later content only when it replaces a skeleton (`aria-busy` or `data-skeleton`). `scrollReveal` holds `[data-reveal]` elements that start below the fold at opacity 0 and plays them in from an IntersectionObserver; stopping it reveals what is pending.
- **List changes.** `lib/listMotion.ts` (`useListMotion`, `FlipGroup`, `DataTable flipIds`): rows carry `data-flip="<id>"`. When the ids change, the old boxes are measured during render, the new ones after commit, and `planListMotion` (pure, tested) returns what moves, enters and leaves: only rows within 240px of the viewport, at most 60 moves, 12 entrances and 8 exits. Leaving rows are cloned into a fixed, `inert`, `aria-hidden` overlay at their old place and fade out. Inline end frames are removed afterwards. The Library query uses `placeholderData: keepPreviousData`.
- **Surfaces.** `CoverImage` fades in on `load` (`data-loaded`). Cards and tiles: `translateY(-1px) scale(1.012)` with `shadow-raised` on hover (web). Buttons: `scale(0.98)` on press (web). `Modal`: a centred dialog fades in from 0.97 and its backdrop fades in (200ms); phone sheets and alerts are unchanged. Theme: `lib/themeFade.ts` runs the change in a View Transition under `html[data-theme-switch]` (300ms); it skips when another transition is running. A transition on every element was tried first and dropped: it cost a style recalculation of the whole page on every scroll frame. Boot: `lib/bootFade.ts` lifts the `index.html` skeleton into a fixed, inert layer before React renders and fades it out after the first commit.
- **Idle animations.** `StatusButton` always renders its three faces so they can slide into each other. Its spinner spins only while pending: an idle spinner at opacity 0 left ~500 infinite CSS animations in a 500-row table and made every scroll frame recalculate their style (~57ms at 4x CPU, now 0.1ms).
- **Sliding selection everywhere (R21.8).** `SlidingPill` has a third placement, `any`, shown on both layouts. Browser chips and Search scope chips put one yellow pill (`chipPill`) in a box-less `<li aria-hidden>`; the chosen chip turns transparent and its label follows. `SegmentedControl` paints its selection with `segmentedPill` (the look the checked segment had: web bordered, phone thick glass) and keeps the segments transparent. Web Settings uses `SegmentedControl` with icons for the theme. Extension Options turns Sync direction from a `<select>` into a radiogroup (`.segmented`, a CSS pill on `--seg-index`, the same `--duration-slide` and `--ease-spring` as the popup tabs; arrow keys move the choice).
- **Reveal on filter and tab change (R21.9).** A chip press calls `requestListReveal()` (browser chips, scope chips, `FilterBar`). The next id change in any `useListMotion` list within 3 seconds reveals the rows on screen with the first-mount stagger instead of gliding, and skips the render-phase measurement. Each list uses a press once (a token). `NavTransitionHost` starts the row stagger during a tab bar cross-fade (`data-nav-dir="fade"`) and still skips it during a push or pop. Phone Search results are a `FlipGroup` (`InsetListRow flipId`).
- **Checks.** `scripts/e2e-motion.mjs` (desktop and phone, reduced motion, a scroll cost check with optional `MOTION_BASELINE_URL`). `scripts/visual-baseline.mjs` takes its screenshots with reduced motion unless `VISUAL_MOTION=play`.
