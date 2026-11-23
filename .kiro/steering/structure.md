# Structure steering

## Ownership

| Path | Owns | Must not |
|---|---|---|
| `server/cmd/astralsync` | process wiring, config, shutdown | SQL or HTTP handlers |
| `server/internal/config` | env parsing and validation | secrets in defaults |
| `server/internal/model` | shared structs, sync operation types, URL normalization | database access |
| `server/internal/store` | schema, migrations, queries, seed; folders, change feed, sync operations | HTTP concerns |
| `server/internal/meta`, `media`, `thumb` | page metadata fetch, image cache, cover cards | API routes |
| `server/internal/auth` | sessions, cookies, device bearer, CSRF | route registration |
| `server/internal/api` | routes, request validation, errors | raw SQL |
| `server/internal/webui` | static files and SPA fallback | API routes |
| `web/src/pages` | route-level composition | fetch implementation |
| `web/src/components` | shared visual primitives | business state |
| `web/src/lib` | API client, auth, format, types, toasts, folder tree, UI hooks | JSX pages |
| `web/src/styles` | app-level composition from tokens | new palette values |
| `extension/entrypoints` | background, popup, options | duplicated API logic |
| `extension/src/lib` | config, sync orchestration, root picker, schedule, sync log | React UI |
| `extension/src/lib/sync` | browser-independent sync engine and the root-guarded bookmarks adapter | `browser.*` outside `browserTree.ts`/`state.ts` |
| `scripts` | Playwright browser checks | product code |
| `packages/design-tokens` | token source and generated CSS | app-specific selectors |
| `.kiro` | spec, steering, hooks | implementation code |

## Where new code goes

- New endpoint: model → store method → `api.Server` handler → register → test.
- New page: `web/src/pages/<Name>Page.tsx` → route in `App.tsx` → sidebar item.
- New reusable control: `web/src/components/ui` → token-backed CSS.
- New extension capability: capability check in `sync.ts`, toggle in Options,
  status count in popup. Never silently enable sensitive collection.
- New visual constant: `packages/design-tokens/tokens.json` first, regenerate,
  then reference the semantic variable. No raw values in components.

## Naming

- Go: `Store`, `Server`, `Manager`; methods are verbs (`CreateBookmark`,
  `ReplaceTabs`). JSON tags are camelCase.
- React: `PascalCase.tsx` for components, `useX` hooks, `camelCase.ts` for
  utilities.
- CSS: `as-` prefix, BEM-ish blocks (`as-share__status`), state with data
  attributes where possible.
- IDs are opaque; never derive behavior from UUID contents.

## API and data rules

- `/api` is canonical; `/v1` aliases for spec compatibility.
- Curated and ephemeral writes stay separate. Promote is the bridge.
- Dedupe belongs in the database (partial unique index) as well as validation.
- A complete tab snapshot may delete the device's previous set; an incomplete
  one may not.
- Never expose a device key after pairing.
