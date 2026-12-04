# Deterministic demo

This is the five-minute walkthrough used for the submission video and for manual
review. The seed data is created on the first server start when the database is
empty.

## Setup

```bash
cp .env.example .env
# Set a local demo sign-in, for example:
#   ASTRALSYNC_OWNER_EMAIL=demo@example.com
#   ASTRALSYNC_OWNER_PASSWORD=demo-password-1
docker compose up --build
```

Open <http://localhost:8080>. If running without Docker, use:

```bash
bun install
make build
set -a; source .env; set +a
cd server && go run ./cmd/astralsync
```

## Demo beats

### 1. Sign in (10s)

Sign in with the email and password from `.env`. The login page exchanges them for an
HttpOnly session. No account is created and the password is not stored in the browser.

### 2. Overview (15s)

The same sections as the phone's Home: the four counts (centred), the Stash with its covers,
tags, folders and **From other browsers** (with Keep). The web adds a **Browsers** list with
each browser's state. Point out the four counts and the two devices:

- 8 seeded bookmarks
- 8 history events
- 4 open tabs
- 2 paired browsers

The small notch in the brand mark and the dashed borders on the bookmarklet and
pairing code are the only Kiroween motif. Everything else is Geist: gray-1000 primary buttons, hairline
borders, Geist Sans, Geist Mono hosts.

### 3. Android share target (25s)

Open this URL in the address bar to simulate the Android share sheet:

```text
http://localhost:8080/share-target?url=https%3A%2F%2Fexample.com%2Fastralsync-demo%3Ffrom%3Dandroid&title=AstralSync%20from%20Android
```

The page validates the URL and shows a review screen (title, folder, tags). Nothing is
saved yet. Press **Save**: it shows **Saved to Stash** and, about a second later, closes the
window the share opened (where the browser refuses, the result stays on screen). **Save and
open** goes to the folder in the Library instead. Open **Bookmarks → Stash** and show the new row.

### 4. Duplicate protection (10s)

Open the same share URL again. The status reads **Already in your vault** and
the total does not change. The server deduplicates on normalized URL.

### 5. Safari and iOS fallbacks (20s)

Go to **Settings**:

- Drag **Save to AstralSync** to the bookmarks bar. The anchor is a real
  `javascript:` URL set after mount (React 19 would otherwise neutralize it).
- Show the **iOS Shortcut fallback** steps and the template:
  `http://localhost:8080/share-target?url=[URL-encoded page link]&title=[Page title]`

Explain that iOS has no Web Share Target API, so the Shortcut reuses the PWA
session.

### 6. Extension pairing (35s)

1. **Devices → Pair a browser** creates a six-digit one-time code.
2. Load `.output/chrome-mv3` as an unpacked extension.
3. Open the extension's **Options**, paste the code, and pair.
4. Open the popup. On the **Save** tab, choose a folder, add tags and press **Save**; the popup shows **Saved in <folder>**.
5. Press **Sync now**. The status shows vault bookmarks, tabs, and history.
6. Open the browser's **Other bookmarks → AstralSync** folder. It holds the
   vault's folders (Bookmarks bar, Other bookmarks, Stash, Mobile bookmarks) with
   the seeded bookmarks inside; personal folders were not touched.

### 6a. Quick capture (45s)

1. Press **Alt+Shift+S** on any web page. A small toast says **Saved** and names the
   folder (Stash). Press it again: **Already saved**.
2. Right-click a link → **Save to AstralSync** → pick a nested folder. The link is
   saved without opening it. **New folder…** and **More folders…** open a small
   window with a searchable folder tree.
3. Type `as` and a space in the address bar, then a word from a bookmark title. Pick a
   suggestion to open it; Enter on plain words opens the dashboard search.
4. Popup → **Save all tabs**: it counts the web tabs, asks for a folder name and
   saves them into one new folder.
5. Popup → **Recent** lists history and open tabs from the vault. **Keep** makes a
   bookmark in Stash; nothing else is writable there.

If a page cannot be scripted (the browser's own pages, extension stores, PDFs), the
words appear in the popup instead, or in the toolbar tooltip as a last resort.

### 6b. Two-way sync and the failsafe (40s)

1. In the browser, create **AstralSync → Other bookmarks → Reading** and drag a
   bookmark into it. Wait two seconds (or press Sync now). In the dashboard,
   the Bookmarks page's folder chips list *Other bookmarks / Reading*, and
   **Folders** (on a phone: View → Manage Folders) shows the tree.
2. Delete that bookmark in the browser. It leaves the dashboard and appears in
   **Bookmarks → Recently deleted**. Press **Restore**; after the next sync it is
   back in the browser.
3. Select seven bookmarks in the browser's bookmark manager and delete them. The
   toolbar badge turns to **?** and the popup shows **Needs review** with the
   counts. Press **Cancel**: nothing changed in the vault. Press **Sync now**, then
   **Apply once**: they move to Recently deleted.
4. Optional: Options → **Sync direction → Receive only**, rename a bookmark in the
   browser, Sync now: the rename is undone.

If demonstrating tabs/history, enable them in Options first. They are opt-in and
private windows are excluded.

### 6c. Import and export (30s)

Settings → **Import bookmarks**. Choose a bookmarks file (for example Chrome's exported HTML). The
preview names the detected format and shows how many bookmarks are new, which are skipped and why;
nothing is written yet. Press **Import**: everything lands in a new `Imported <date>` folder. Press
**Undo this import** to move it to Recently deleted. Then Settings → **Export bookmarks** and download
HTML, CSV or JSON. The extension's Options page has the same Import section.

### 7. Keep (20s)

- **History** → pick a row → **Keep**. Toast: “Kept in Stash.”
- **Open tabs** → pick a tab → **Keep**. Toast: “Tab kept in Stash.”
- Open **Bookmarks → Stash** to show both.

The original history/tab rows remain read-only; keeping never mutates them.

### 8. Close (10s)

Show the README and `.kiro/specs/astral-sync/`. Mention:

- self-hosted single binary + SQLite,
- Geist-only visual system,
- Apache-2.0,
- Android share target plus Safari/iOS fallbacks,
- extension built for Chrome/Firefox.

## Reset the demo

```bash
docker compose down -v
docker compose up --build
```

Or delete the local database and restart:

```bash
rm -f astralsync.db astralsync.db-shm astralsync.db-wal
```
