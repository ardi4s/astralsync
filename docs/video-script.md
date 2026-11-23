# Video script (under 3 minutes)

Format: 1440×900 browser capture, no music, plain English narration. Keep the
cursor deliberate and cut dead time. The final video must be public and under
three minutes.

| Time | Picture | Narration |
|---|---|---|
| 0:00–0:12 | Title card: AstralSync, “Your browsers, stitched.” | “Every browser keeps its own memory. Bookmarks here, history there, tabs somewhere else. AstralSync is a small, self-hosted seam between them.” |
| 0:12–0:28 | Architecture slide: Go + SQLite, React PWA, WXT extension | “One Go binary and one SQLite file. A React PWA for the vault, and a browser extension that contributes bookmarks, opt-in tabs, and opt-in history. No cloud account.” |
| 0:28–0:42 | Login with the owner email and password; Overview loads | “Sign in with the owner email and password from the server config. It becomes an HttpOnly session. The seeded vault shows eight bookmarks, eight history events, four tabs, and two browsers.” |
| 0:42–1:05 | Paste `/share-target?url=…&title=…`; success state | “This is the Android Web Share Target. The PWA extracts the URL, validates it, saves it to Inbox, and returns to the dashboard. The manifest uses GET so the share route can read query parameters directly.” |
| 1:05–1:18 | Share the same URL again; “Already in your vault” | “Same link again: the server deduplicates on the normalized URL and the page says it is already in the vault.” |
| 1:18–1:38 | Settings; drag bookmarklet; iOS template | “Safari and iOS have no Web Share Target. Settings gives a real draggable bookmarklet and an iOS Shortcut template. Both use the same share route and the existing PWA session.” |
| 1:38–2:05 | Devices → Pair a browser → code; extension Options pair; popup save/sync | “The extension pairs with a one-time code. The server stores only a hashed device key. The extension syncs one bookmark folder both ways, by default a dedicated AstralSync folder, and the popup can save the current tab or run a sync.” |
| 2:05–2:25 | Other bookmarks → AstralSync folder: move a bookmark, delete one, mass-delete to show Needs review | “Folders, order and deletions sync both ways, only inside the sync folder. A run that would delete a lot waits for Apply once, and deleted bookmarks stay in Recently deleted for 90 days. Tabs and history are opt-in, read-only, and exclude private windows.” |
| 2:25–2:42 | History Promote, Tabs Promote, Inbox rows | “History and open tabs never mutate bookmarks directly. Promote is the only bridge, and it always lands in Inbox.” |
| 2:42–2:55 | README + `.kiro/specs/astral-sync/` + SUBMISSION | “The build is spec-first: requirements, design, tasks, steering, and hooks live in the repository. Apache-2.0, self-hosted, and stitched with the Geist design system.” |
| 2:55–3:00 | End card: repo URL | “AstralSync. Your browsers, stitched.” |

## Capture notes

- Use a fresh database so the counts are exactly 8 / 8 / 4 / 2.
- Before recording, run `make build`; serve the built PWA from the Go server so
  the URL is always `:8080`.
- Keep the extension popup and options page in separate windows or tabs; do not
  show the extension’s local storage or real bookmarks.
- Blur or avoid personal bookmarks outside the sync folder.
- The video must be public on YouTube/Vimeo and linked in Devpost.
