# Structure steering

## Ownership

| Path | Owns | Must not |
|---|---|---|
| `server/cmd/astralsync` | process wiring, config, shutdown | SQL or HTTP handlers |
| `server/internal/config` | env parsing and validation | secrets in defaults |
| `server/internal/model` | shared structs, sync operation types, URL normalization | database access |
| `server/internal/store` | schema, migrations, queries, seed; folders, change feed, sync operations | HTTP concerns |
| `server/internal/transfer` | import parsers (one file per format), the import plan and rules, export writers | HTTP, SQL, network |
| `server/internal/meta`, `media`, `thumb` | page metadata fetch, image cache, cover cards | API routes |
| `server/internal/auth` | sessions, cookies, device bearer, CSRF | route registration |
| `server/internal/api` | routes, request validation, errors | raw SQL |
| `server/internal/webui` | static files and SPA fallback | API routes |
| `web/src/pages` | route-level composition | fetch implementation |
| `web/src/components` | shared visual primitives | business state |
| `web/src/lib` | API client, auth, format, types, toasts, folder tree, sync summary, UI hooks | JSX pages |
| `web/src/styles/theme` | `@theme` token wiring and `@custom-variant`s | component selectors, palette values |
| `web/src/styles/pwa` | `@utility` rules that cannot be classes (glass + fallbacks, safe areas, scrollbars) | page layout |
| `web/src/**/<Name>.styles.ts` | `cva` class maps for one component | logic, raw colors |
| `extension/entrypoints` | background, popup, options | duplicated API logic |
| `extension/src/lib` | config, sync orchestration, root picker, schedule, sync log | React UI |
| `extension/src/lib/sync` | browser-independent sync engine and the root-guarded bookmarks adapter | `browser.*` outside `browserTree.ts`/`state.ts` |
| `scripts` | Playwright browser checks | product code |
| `packages/design-tokens` | token source and generated CSS | app-specific selectors |
| `.kiro` | spec, steering, hooks | implementation code |

## Where new code goes

- New import format: one file in `server/internal/transfer` with `Detect` and `Parse`, registered in `init`, a fixture in `testdata/` (hand-written ones say so in its README), and an entry in the exclusivity test (each fixture is claimed by exactly one importer).
- New endpoint: model → store method → `api.Server` handler → register → test.
- New page: `web/src/pages/<Name>Page.tsx` → route in `App.tsx` → sidebar item.
- New reusable control: `web/src/components/ui/<Name>/<Name>.tsx` plus
  `<Name>.styles.ts` (cva, Tailwind utilities from tokens).
- New extension capability: capability check in `sync.ts`, toggle in Options,
  status count in popup. Never silently enable sensitive collection.
- New visual constant: `packages/design-tokens/tokens.json` first, regenerate,
  then reference the semantic variable. No raw values in components.

## Naming

- Go: `Store`, `Server`, `Manager`; methods are verbs (`CreateBookmark`,
  `ReplaceTabs`). JSON tags are camelCase.
- React: `PascalCase.tsx` for components, `useX` hooks, `camelCase.ts` for
  utilities.
- Styles: Tailwind utilities in `*.styles.ts`; component state through data
  attributes and `data-[state=…]:` variants. Tests and scripts select by role,
  label or `data-*`, never by a styling class.
- IDs are opaque; never derive behavior from UUID contents.

## API and data rules

- `/api` is canonical; `/v1` aliases for spec compatibility.
- Curated and ephemeral writes stay separate. Promote (Keep in the UI) is the bridge.
- Dedupe belongs in the database (partial unique index) as well as validation.
- A complete tab snapshot may delete the device's previous set; an incomplete
  one may not.
- Never expose a device key after pairing.
