# Kiro hooks

These hooks use the current standalone `.kiro/hooks/*.json` schema (`version:
v1`, PascalCase triggers, command or agent actions).

| Hook | Trigger | Effect |
|---|---|---|
| `go-format-test.json` | save a `server/**/*.go` file | `gofmt` the file, then run Go tests |
| `web-typecheck.json` | save a `web/src/**/*.ts(x)` or CSS file | run the web typecheck |
| `spec-traceability.json` | save a `.kiro/specs/**/*.md` file | ask the agent to verify requirement/design/task traceability |

They are intentionally small: no secrets are printed, nothing outside the repo
is modified, and no command deletes data. `make test` remains the explicit
full-suite gate.
