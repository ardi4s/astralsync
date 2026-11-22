# iOS-style mobile redesign (PWA)

Checkpoint before this work: commit `27766ac`. Revert with `git revert` or
`git checkout 27766ac -- web/` if the result is rejected.

Sources: `~/.agents/skills/ios-design` (SKILL.md, reference/mobile-controls.md,
reference/anti-slop-craft.md, reference/audit.native.md) and
`~/.config/opencode/skills/ui-ux-pro-max` (references/pro-rules.md).
Audit screenshots of the starting point: `/tmp/ios-audit/*.png`.

## Ground rules (every agent)

1. **Scope is the mobile shell only**: `MOBILE_SHELL_QUERY` (≤960px) for shell
   and navigation, `PHONE_QUERY` (≤640px) where a phone-only layout is needed.
   Desktop (≥961px) must look and behave exactly as before.
2. **Geist stays.** iOS is the interaction and layout grammar, not the look: no
   SF fonts, no iOS blue, no fake status bar, no glass on every card, no raw
   colors. Only CSS variables from `@astralsync/design-tokens`. One accent
   (`--color-primary`). Radii from `--radius-*` only.
3. **CSS ownership.** Do not edit `web/src/styles/app.css` except where your
   task says so. Each task owns one file under `web/src/styles/ios/` (already
   imported at the end of `app.css`). Override old rules there.
4. **File ownership** is listed per task. Need a change in a file you don't
   own? Don't edit it; describe it in your final report.
5. **Accessibility**: icon-only buttons get `aria-label`; tap targets ≥44×44px;
   every swipe action also exists in the "⋯" menu; reduced motion respected;
   focus visible; copy stays plain (steering `geist.md`).
6. **Motion** (anti-slop-craft): tabs never animate; press feedback on press-in,
   100–150ms (row = background highlight, card = scale 0.97, bar button =
   opacity); sheets/menus ≤300ms strong ease-out; reduced motion → no transform.
7. **Checks before you report**: `cd web && bun run typecheck && bun run test`
   (bun is at `~/.bun/bin`). Do NOT run `bun run build`, docker, or git
   commit — the supervisor does that. Report files changed and anything left.

## Phase A — Foundation (one agent, runs first)

Owns: `components/app/*`, `components/ui/*` (new and existing), `lib/haptics.ts`,
`lib/useTransientBack.ts`, `App.tsx`, `index.html`, `styles/app.css` (only to add
imports), `styles/ios/shell.css`, `styles/ios/components.css`, new
`pages/MorePage.tsx`. Must create empty `styles/ios/{library,ephemeral,home,settings}.css`
and import all six files at the end of `app.css`.

- [ ] A1 **Navigation bar per screen.** Extend `PageHeader` (backward compatible)
  with `subtitle?`, `navLeading?`, `navTrailing?`, `search?`, `backTo?`,
  `backLabel?`. On mobile: sticky compact bar (`as-navbar`, safe-area top) with
  leading/trailing slots and a small centered title that fades in only after the
  large title scrolls out (IntersectionObserver); large title below; `subtitle`
  shown under it; `description` and `actions` hidden; `search` rendered under
  the large title. Desktop renders exactly as today.
- [ ] A2 **Remove the global top bar on mobile.** `Topbar` (brand mark + global
  search) hidden ≤960px. Desktop unchanged.
- [ ] A3 **Tab bar iOS-style.** No 2px top line; active = `--color-text` +
  heavier stroke, inactive = muted. Re-tapping the active tab scrolls to top
  (instant if reduced motion). "More" becomes a `NavLink` to `/more`; the mobile
  drawer is no longer opened from the tab bar (desktop sidebar unchanged).
- [ ] A4 **More screen** `/more` (`MorePage`): inset grouped list — Search,
  Devices, Settings (chevron rows), then sync status and version as plain rows.
  On desktop, `/more` redirects to `/`.
- [ ] A5 **Routes** pre-registered for Phase B: `/more`, `/settings/:section`
  (renders `SettingsPage`, which reads the param later).
- [ ] A6 **Primitives** in `components/ui`:
  - `NavBarButton` (text or icon, 44px target, opacity press state, `aria-label`).
  - `InsetList` (section with optional `header`/`footer`) + `InsetListRow`
    (`leading`, `title`, `subtitle`, `trailing`, `chevron`, `to`/`href`/`onClick`,
    `destructive`, `children` override). Hairline separators inset to the text
    edge, background highlight on press.
  - `SegmentedControl` (radiogroup semantics, keyboard arrows).
  - `ActionMenu`: add optional `trigger` (custom icon + label) and
    `MenuItem.checked` (shows a check, `role="menuitemradio"` on desktop).
- [ ] A7 **Sheets (Modal).** On phone: drag the grabber/header down to dismiss
  (pointer events, follow finger, dismiss past ~30% or fast flick, spring back
  otherwise; disabled when reduced motion → still closable). New optional props
  `confirmLabel`, `onConfirm`, `confirmDisabled`, `confirmPending`,
  `confirmForm` (id of a form to submit): when present on phone, header becomes
  Cancel (left) · title (center) · confirm (right) and the X is hidden. Existing
  callers keep working unchanged.
- [ ] A8 `lib/useTransientBack(active, onExit)`: while `active`, push one
  history entry; browser/Android back calls `onExit` instead of leaving the
  page; exiting by UI pops the entry. Unit test it.
- [ ] A9 `lib/haptics.ts`: `haptic("light" | "success" | "warning")` guarded
  `navigator.vibrate` (no-op if unsupported or reduced motion). Unit test.
- [ ] A10 `index.html`: `apple-mobile-web-app-status-bar-style` →
  `black-translucent`; keep safe-area padding correct in `shell.css`.
- [ ] A11 Global press feedback utility `.as-pressable` and fix
  `.as-page` padding now that the top bar is gone on mobile.

## Phase B — Screens (four agents in parallel, after A)

Each agent owns only its page files + its `styles/ios/<file>.css` + tests for it.

### B1 Library — `pages/BookmarksPage.tsx`, `lib/layout.ts(+test)`, `styles/ios/library.css`
- [ ] Nav bar trailing: "Select", "+" (add), View menu (`ActionMenu` with
  `trigger`; sort options + layout options as `checked` items). Remove the
  sort select, layout toggle, count row and FAB on mobile. Count → `subtitle`.
- [ ] One search field (`search` slot); no second search on the screen.
- [ ] Folder chips smaller, borderless pills, horizontal scroll, selected =
  filled `--color-text` pill.
- [ ] Selection mode: nav bar = "Select All"/"Deselect All" (leading),
  "N Selected" title, "Done" (trailing). Tab bar replaced by a bottom toolbar
  with Delete (danger, disabled at 0). `useTransientBack` exits select mode.
- [ ] Default layout on phone = list (no stored preference). Rows: press
  highlight; cards/tiles: scale 0.97 press. Cards without cover: compact
  (favicon + domain block), no empty 16:10 area.
- [ ] `haptic("warning")` on delete confirm. Desktop unchanged.

### B2 History + Tabs — `pages/HistoryPage.tsx`, `pages/TabsPage.tsx`, `styles/ios/ephemeral.css`
- [ ] Remove description, "Ephemeral" badge and stat card on mobile; count →
  `subtitle`; filter → `search` slot.
- [ ] Inset grouped list (Tabs: one section per device). Row: favicon/leading,
  title, domain · device · time as subtitle (no truncated device chip), ⋯ menu
  trailing (Open, Copy link, Promote). Tap row opens the link in a new tab.
- [ ] Swipe right = Promote (`SwipeRow`), `haptic("success")` on success.
  No always-visible Promote button or ↗ icon on mobile.
- [ ] Empty and loading states shaped like the list. Desktop unchanged.

### B3 Home + Search — `pages/OverviewPage.tsx`, `pages/SearchPage.tsx`, `styles/ios/home.css`
- [ ] Home: nav bar "+" (add bookmark). Stats as compact 2×2 grid. Hide
  description, Open inbox/Add buttons and Quick actions on mobile.
  Recently saved, Paired devices, Recent activity → `InsetList` with a
  "See All" header action.
- [ ] Search: field in `search` slot with a Cancel button while focused,
  `enterKeyHint="search"`, no separate Search button on mobile; recent
  searches (localStorage, max 8, "Clear" action); plain empty state.

### B4 Settings + Devices — `pages/SettingsPage.tsx`, `pages/DevicesPage.tsx`, `styles/ios/settings.css`
- [ ] Settings root on mobile: inset grouped list. Appearance = `SegmentedControl`
  inline. Rows with chevron to `/settings/share`, `/settings/bookmarklet`,
  `/settings/shortcut` (read `:section`; each subpage uses `backTo="/settings"`).
  Sign out (if present) as a destructive row. Desktop keeps the current page.
- [ ] Devices: nav bar "+" = Pair a browser. Rows: device icon, name,
  "Chrome · macOS · Last seen …" subtitle, status text trailing. Revoke via
  swipe left + ⋯ menu, always with confirmation. Hide the vault card on mobile.
- [ ] Pair flow sheet uses the new Modal confirm/cancel header where it fits.

## Phase C — Integrate and verify (one agent, after B)

- [ ] Resolve reported cross-file needs. Typecheck, vitest, `bun run build`,
  `bun run audit:tokens`, `cd server && go test ./...`.
- [ ] Update `.kiro/specs/astral-sync/design.md` + `tasks.md` (mobile grammar),
  `docs/browser-matrix.md` (what was checked, in what browser), README line on
  "Phone app feel".
- [ ] Redeploy dev only: `docker compose -f docker-compose.dev.yml up -d --build`
  (never the default compose file), confirm `/healthz` 200 on :8090.

## Phase D — Audit (independent agent + supervisor)

- [ ] Screenshots with agent-browser (`--args --no-sandbox`, device iPhone 14,
  dark and light, plus 375px width) of every screen and key states (select
  mode, sheets, More, Settings subpage). Credentials from `.env`, never printed.
- [ ] Check every item above and the ios-design rules: one search per screen,
  nav bar grammar, tabs peers, back consumes transient state, sheet drag, press
  feedback, 44px targets, no horizontal overflow, desktop (1280px) unchanged.
- [ ] Output PASS/NEEDS_CHANGES per item with evidence path.

## Phase A API

Done in Phase A. Phase B agents: use these, do not re-implement them.

**CSS import note.** `@import` must come first in a stylesheet, so the six
`styles/ios/*.css` files are imported from `web/src/main.tsx` (after
`global.css`, which pulls in `app.css`). `app.css` was not edited. Load order
guarantees the ios files override `app.css` at equal specificity.

**Mobile rendering is chosen in JS** with `useMediaQuery(MOBILE_SHELL_QUERY)`
(≤960px). Props marked "mobile only" are ignored on desktop.

### `PageHeader` (`components/app/PageHeader.tsx`)
New optional props: `subtitle`, `navLeading`, `navTrailing`, `search`, `backTo`,
`backLabel`. On mobile `description` and `actions` are NOT rendered, so move
mobile actions into `navTrailing`. `navLeading` overrides the `backTo` button.
```tsx
<PageHeader title="Library" subtitle="42 bookmarks" description="…" actions={<Desktop/>}
  navTrailing={<NavBarButton aria-label="Add bookmark" icon={<Plus size={22} />} onClick={add} />}
  search={<input className="as-input" type="search" />} />
<PageHeader title="Sharing" backTo="/settings" backLabel="Settings" />
```
Classes: `as-navbar`, `as-navbar__side--start|end`, `as-navbar__title`,
`as-page-header--large`, `as-page-subtitle`, `as-page-search`.
Sticky works because the bar is a sibling inside `<main class="as-page">`; keep
`<PageHeader>` as a direct child of the page fragment.

### `NavBarButton` (`components/ui/NavBarButton.tsx`)
Props: `children` (text), `icon`, `aria-label`, `onClick`, `to`, `disabled`,
`strong` (600 weight, for "Done"), `destructive`, `className`. 44px target, opacity on press.
```tsx
<NavBarButton onClick={exit} strong>Done</NavBarButton>
<NavBarButton aria-label="Add bookmark" icon={<Plus size={22} />} onClick={add} />
<NavBarButton to="/settings" aria-label="Settings" icon={<Settings size={20} />} />
```

### `InsetList` / `InsetListRow` (`components/ui/InsetList.tsx`)
`InsetList`: `header`, `headerAction` (e.g. "See All"), `footer`, `aria-label`
(needed when there is no `header`), `className`. Children must be `InsetListRow`.
`InsetListRow`: `leading` (32px box), `title`, `subtitle`, `trailing` (value text inside the
tap area), `accessory` (controls that must stay outside the tap area, e.g. an `ActionMenu`),
`chevron` (default true when `to`), `to` | `href` (new tab) | `onClick`, `destructive`,
`children` (replaces the whole row content), `className`, `aria-label`.
```tsx
<InsetList header="Recently saved" headerAction={<Link to="/bookmarks">See All</Link>}>
  <InsetListRow leading={<Favicon/>} title="Go by Example" subtitle="gobyexample.com · 2h" to="/bookmarks" />
</InsetList>
<InsetListRow title={host} subtitle="Chrome · 3m" href={url} accessory={<ActionMenu label="Actions for x" title="x" items={items} />} />
<InsetListRow title="Sign out" destructive onClick={logout} />
```
To make a row swipeable, do not wrap `InsetListRow` in `SwipeRow` (the row is an `<li>`).
Pass `<SwipeRow …>…</SwipeRow>` as the row's `children` and build the row content inside it.

### `SegmentedControl` (`components/ui/SegmentedControl.tsx`)
Props: `value`, `onChange`, `options: {value,label,icon?}[]`, `label` (group name), `className`.
Radiogroup; arrows/Home/End move and select.
```tsx
<SegmentedControl label="Appearance" value={theme} onChange={setTheme}
  options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} />
```

### `ActionMenu` (`components/ui/ActionMenu.tsx`)
New: `trigger?: { icon?, text?, className? }` replaces the "⋯" button (use for the Library "View"
menu; `label` stays the accessible name); `MenuItem.checked?: boolean` shows a check
(`role="menuitemradio"` + `aria-checked` on desktop, `aria-pressed` in the phone sheet).
```tsx
<ActionMenu label="View options" title="View" trigger={{ icon: <SlidersHorizontal size={20} /> }}
  items={[{ id: "list", label: "List", checked: layout === "list", onSelect: () => setLayout("list") }]} />
```

### `Modal` (`components/ui/Modal.tsx`)
New optional props: `confirmLabel`, `onConfirm`, `confirmDisabled`, `confirmPending`,
`confirmForm` (form id; renders a submit button with `form=`). On phone with `confirmLabel` the
header is Cancel · title · confirm and the X is hidden; on desktop nothing changes. On phone
every sheet drags down from the grabber/header (30% or flick dismisses; no drag under reduced
motion) and Android/browser Back closes it (via `useTransientBack`).
```tsx
<Modal open title="Pair a browser" onClose={close} confirmLabel="Create" confirmForm="pair-form" confirmPending={busy}>
  <form id="pair-form" onSubmit={submit}>…</form>
</Modal>
```
Keep the existing `footer` buttons for desktop; hide duplicates on phone with your own CSS if both show.

### `useTransientBack(active, onExit)` (`lib/useTransientBack.ts`)
While `active`, one history entry exists; Back calls `onExit` rather than leaving; closing the UI by
hand pops the entry. Swapping sheets in one render reuses the entry.
```tsx
const [selecting, setSelecting] = useState(false);
useTransientBack(selecting, () => setSelecting(false));
```

### `haptic(kind)` (`lib/haptics.ts`)
`"light" | "success" | "warning"`. No-op without `navigator.vibrate` or under reduced motion;
returns whether it fired.
```tsx
import { haptic } from "../lib/haptics";
onSuccess: () => haptic("success");
```

### Press feedback (`styles/ios/shell.css`)
`.as-pressable` = background highlight (rows). Add `.as-pressable--card` (scale 0.97; opacity
under reduced motion) or `.as-pressable--bar` (opacity 0.5). 
```tsx
<a className="as-pressable">row</a>
<Link className="as-pressable as-pressable--card">card</Link>
<button className="as-pressable as-pressable--bar">bar</button>
```
CSS var `--as-ease-out` (strong ease-out) is available globally.

### Shell and routes
- Top bar hidden ≤960px. `.as-page` has `padding-top: 0` on mobile; screens without a
  `PageHeader` get status-bar padding automatically (`:not(:has(.as-navbar))`).
- Tab bar: Home, Library, History, Tabs, **More** (a link to `/more`; also active on
  `/devices`, `/settings*`, `/search`). Re-tapping the current tab scrolls to top. The mobile
  drawer is gone (Sidebar remains for desktop).
- Routes: `/more` (`MorePage`, redirects to `/` on desktop), `/settings/:section`
  (renders `SettingsPage`; it does not read the param yet).
- `index.html` status bar style is `black-translucent`.
- Other tokens/classes: `as-inset*`, `as-segmented*`, `as-navbtn(--icon|--strong|--danger)`,
  `as-menu__check`, `as-sheet-action__check`, `as-dialog__drag|grabber|header--bar`, `as-more`.

### Not covered / notes for Phase B and C
- With `actions` hidden on mobile, every page that relied on header actions loses them on phones
  until its Phase B migration adds `navTrailing`.
- Bottom toolbars (Library select mode) and the old `.as-fab`/`.as-bulk-bar` are untouched; B1 owns them.
- `ShareTargetPage`/`LoginPage` get status-bar padding via `.as-standalone` only.
