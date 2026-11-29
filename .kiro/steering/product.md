# Product steering

## One sentence

AstralSync is a self-hosted seam between browsers: one vault for curated
bookmarks plus read-only history and open tabs, with Android, Safari, and iOS
paths that do not require a cloud account.

## User

One technical operator who runs a small server, uses more than one browser, and
wants their own links without a SaaS. They care about privacy, a clean interface,
and being able to revoke a browser. They do not need teams, sharing, or social
features.

## Two data planes

1. **Curated**: folders and bookmarks. Durable, taggable, searchable, mirrored
   into the extension’s dedicated `AstralSync` folder.
2. **Ephemeral**: history events and active tabs. Read-only, time-bounded,
   opt-in. The only bridge to the curated plane is **Promote to Bookmark**. The interface calls it **Keep** (owner decision 2026-11-25); the API
   routes, spec and code keep the name Promote.

The default save folder, where a share, a quick save or Keep lands, is called **Stash** (owner decision 2026-11-28). Its API kind is `stash`; older databases are migrated when the server starts.

A bookmark remembers which paired browser first saved it (`source_device_id`: sync, quick
save, or Keep from that browser's history or tabs), so the phone can filter by browser.
Bookmarks added in the dashboard or by the share target have none and show as the "Vault".

A row in History or Open tabs whose address is already a bookmark shows as Kept, from the vault (`bookmarked` on the row), until the bookmark is deleted. Status lines (sync, kept, counts) must be computed, never fixed text.

Never let history or tabs mutate bookmarks implicitly. Bookmark sync may create,
move, reorder and delete items, but only inside the sync root the owner chose
(owner decision 2026-11-23). The default root is the `AstralSync` folder; picking
another root needs an explicit confirmation. Nothing outside the root is ever
touched. Deletions are protected by a failsafe, tombstones and a "Recently
deleted" list in the dashboard.

## Demo path

Sign in with the owner email and password → overview → Android `/share-target` save →
duplicate message → Settings bookmarklet/iOS fallback → Devices pairing →
extension save/sync → promote history or tab → close. The deterministic script
is `docs/demo.md`.

## Browser support

- Chrome, Edge and Firefox desktop: extension (Edge is the Chromium build).
- Chrome Android: installed PWA + Web Share Target only. Do not claim extension
  support.
- Safari macOS: PWA + bookmarklet.
- iOS Safari: PWA + Shortcut.
- No Safari/iOS extension (owner decision 2026-11-24: deferred; Safari has no
  bookmarks or omnibox API and needs macOS and Xcode); no Firefox Android
  extension claim.

## Non-goals

- Multi-tenant accounts, teams, public sharing.
- Cloud hosting, telemetry, ads.
- Reading page content, form data, cookies, or private windows.
- AI features that block core sync. AI is optional and may be absent.
- A second visual system. Geist only.

## Kiroween constraints

- Public repository, Apache-2.0.
- `.kiro/` at the repository root, not ignored.
- Working demo with seeded data.
- English README. The Devpost form carries the description and the Kiro
  write-up; drafts such as `SUBMISSION.md` and the video script stay local
  (git-ignored, owner decision 2026-11-23). Third-party disclosures live in the
  README.
- Public video under 3 minutes.
- Honest disclosure of tools, pre-existing code, and third-party assets.
- The Frankenstein category is expressed by assembly and a restrained stitched
  seam, not horror decoration.
