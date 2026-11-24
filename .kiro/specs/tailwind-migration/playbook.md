# Migration playbook

How one component moves from the legacy stylesheets to Tailwind without any
visible change. `components/ui/Button/` is the worked example.

## Where things are

- Legacy rules: `web/src/styles/app.css`, `web/src/styles/ios/*.css`, and the
  shared token package `packages/design-tokens/src/components.css` and
  `base.css` (also used by the extension: never edit those two for the web).
- `web/src/styles/global.css` imports the legacy files into `@layer legacy`,
  which sits below `utilities`. **Any utility beats any legacy rule**, whatever
  the specificity. So a component either keeps a legacy class and adds no
  utility for the same property, or drops the legacy class and reproduces every
  property it carried.
- The theme: `styles/theme/*.css` (colors, type, space, variants) and
  `styles/pwa/*.css` (`glass-*`, `pt-safe`, `pb-safe`, `no-scrollbar`).

## Steps per component

1. Collect every rule that matches the component's classes, in all legacy
   files, including descendant rules from other blocks
   (`.as-dialog__panel .as-button`), fallback lists in `ios/glass.css`, and
   `@media` / `@supports` wrappers.
2. Measure the real computed values in a browser before trusting the source:
   later rules and token redefinitions (desktop `--control-height-*` in
   app.css) change the result. The style diff is the oracle.
3. Write `<Name>/<Name>.styles.ts` with `cva`. Literal class strings only.
   - Values both styles share: unprefixed. Different: `web:` and `pwa:`.
   - `hover:` styles that only existed on the web: `web:…hover:`.
   - Press feedback is `motion` (`usePress`, `components/ui/Pressable`): scale
     0.96 while pressed on the PWA, opacity 0.7 under reduced motion. Colour and
     opacity press states stay `transition-*` utilities.
   - Container context: give the container a `data-*` attribute and use
     `in-data-<name>:` in the child (`data-large-controls`, `data-dialog-footer`,
     `data-stretch-buttons`). Never select by styling class.
   - Colors only from the theme (`bg-surface`, `text-ios-tint-text`,
     `border-glass-edge`). A missing semantic color goes into
     `packages/design-tokens/src/semantic.css` plus `theme/colors.css`.
   - Sizes: the Geist role when size and line height match (`text-copy-13` is
     13/18, `text-button-14` 14/20, `text-label-13` 13/16); otherwise the exact
     px (`pwa:text-[15px]/[22px]`). Spacing on the 4px scale (`p-4` = 16px) or
     a token (`h-(--control-height-md)`).
   - Glass: `pwa:glass-card|thick|thin|chrome|float|track` plus
     `pwa:border-glass-edge` and `pwa:shadow-glass-*`. The utilities carry their
     own no-backdrop and reduced-transparency fallbacks.
4. Move the component into `<Name>/` with an `index.ts`, so imports of
   `components/ui/<Name>` keep working. Merge classes with `cn()`.
5. Remove the legacy class from the markup. Keep a legacy class only when it is
   still needed by a not-yet-migrated owner, and say so in a comment.
6. Delete legacy rules that no longer match anything **in web/src styles only**.
   A rule is dead when no `.tsx` emits its class.
7. Add `<Name>.styles.test.ts` for the variant map when the component has
   variants.

## Proof

After each component (or small group):

```bash
cd web && bun run typecheck && bun run test && bun run build
node scripts/visual-baseline.mjs --strict-styles   # must print 74/74 and 74/74
bun run audit:tokens
```

The style diff ignores only spellings that render the same (Tailwind's
layered box-shadow, background position without an image) and motion state
(transitions, animated transforms). Everything else must be identical. When a
difference cannot be removed, stop and report it with the diff and screenshots;
do not update the baseline.

## Known legacy quirks kept on purpose

- PWA buttons have no horizontal padding: the old rule used `--space-5`, which
  does not exist. Kept (`pwa:px-0`) so nothing moves; to be decided by the owner.
- The Modal sheet at ≤640px keeps a phantom `::before` (`max-[640px]:before:*` in
  `Modal.styles.ts`). The old sheet handle was hidden by a later rule but kept its
  computed size (36×4, margins, radius, fill), and the style check records it.
  It is never rendered; delete it with the legacy files in task 10, and refresh
  the baseline then if the owner agrees.
- On the PWA the dialog panel has a 1px glass border on all sides at ≤640px: the
  old `border-right/bottom/left: 0` of the phone sheet lost to the glass pass
  (`border: 1px solid`) in a later file. The sheet corners are all `radius-lg` for
  the same reason. Reproduced as measured, not as written.
- Sheet actions and the Cancel/Done header buttons set `border: 0`, which leaves
  border style `none`. Tailwind's `border-0` only zeroes the width and the style
  stays `solid`, so use `border-none` (and `[border-inline-style:none]` next to a
  single `border-t`).
- A legacy shorthand like `place-items: end center` has two values;
  `place-items-end` sets both to `end`. Use `[place-items:end_center]`.
- Descendant-by-context rules (`.as-navbar__side .as-navbtn`) become a container
  attribute plus `in-data-*:`. `PageHeader` now carries `data-navbar-side`;
  Modal's Cancel/Done header carries `data-bar-header`.
- `NavBarButton` fades in 100 ms on the web and 200 ms on the PWA (the old
  `as-press--bar` timing). The ActionMenu navigation-bar trigger asks for 100 ms
  at every width.
- The page row of the Settings theme switch is `segmentRow` (`pwa:px-4 pwa:py-2`) in
  `pages/SettingsPage.styles.ts`; the control's full width is `pwa:w-full` at the call site.
- The only classes the web still emits are the design-token package's
  (`as-input`, `as-select`, `as-field`, `as-label`, `as-error`, `as-input--search`,
  `as-switch`, `as-visually-hidden`); see "Kept on purpose (task 9)". Task 9 removed
  `as-dialog__*`, `as-row-menu`, `as-icon-button` and the `as-inset__*` row parts. Task 4 removed the motion ones (`as-press*`,
  `as-pressable*`, `as-slide-pill`, `as-skeleton--shimmer`, `as-spin`,
  `as-copy-button*`, `as-status-button*`, `as-roll*`, `as-count`, `as-popover`,
  `as-menu__item`) and deleted `styles/ios/motion.css`.
- The ActionMenu popover is placed while it wears its entrance start pose
  (`translateY(-4px) scale(0.94)`), as it did under the old CSS animation, so
  `place()` measures the scaled box and the popover sits about 13px right of a
  strict right-align. Kept so nothing moves; fixing it is an owner decision.
- The old CSS entrances held their end frame (`fill-mode: both`), which kept the
  element on its own compositor layer and made Chrome draw its text, and text
  after it, in greyscale antialiasing. `lib/holdEndFrame.ts` holds the same end
  frame after a `motion` entrance (ActionMenu popover and items, ambient layers)
  so the at-rest pixels stay identical.

## Kept on purpose (tasks 5 and 6)

- **Toasts.** `lib/toast.tsx` keeps its API (`ToastProvider`, `useToast().notify(message, tone)`) on `sonner` with `<Toaster>` and `toastOptions.unstyled`. Sonner injects an unlayered stylesheet that beats utilities, so the properties it sets (`width`, `display`, `gap`, `overflow-wrap`, `z-index`) carry `!`. The Toaster mounts on the first notification, inside an empty fixed region (`toastRegion`) that is the old `.as-toast-region` kept as a parity shim: the visual check sees the same element. Drop it with the baseline refresh (task 10). Stack of three, 8px gap, same 4.2s timer.
- **The offline banner is `display: none` on the web (≥961px).** The old `.as-offline` was hidden by default and only shown at ≤960px. Kept; whether desktop should show it is an owner decision.
- **No `select-none` on the tab bar or navigation bar, and no `overscroll-none`.** Neither existed before (`PullToRefresh` sets `overscroll-behavior-y` on the root at runtime only). Adding them changes behaviour and `user-select`, so they belong to task 12.
- **Single-side borders** keep the other sides' colour: `border-r border-solid border-r-border`, not `border-border` (the old rules set one side's colour; the rest stayed `currentcolor` and the style check reads all four).
- **Tailwind spellings that differ from the old values:** `justify-self-start|end` is `flex-start|flex-end` (use `[justify-self:start]`); `items-start` on a grid is `flex-start` (use `[align-items:start]`); `outline-none` leaves a 2px outline width and the focus colour (use `[outline:none]`, old `outline: none`); `translate-*` sets `translate`, not `transform` (use `[transform:translateY(...)]`).
- **Dead-but-computed values.** The old `.as-tabbar` was `display: flex` with a leftover `grid-template-columns: repeat(5, …)`; the style check reads it, so `tabbar` carries `grid-cols-[repeat(5,…)]`. The hidden top bar and sidebar at ≤960px keep every computed value they had.
- **`@media` stacking.** `pwa:` and `max-[600px]:` on the same property: the later rule wins only when written `pwa:max-[600px]:` (Topbar, OfflineBanner).
- **Hooks are data attributes now.** `data-tabbar`, `data-navbar`, `data-glass="capsule|search|nav-side|toolbar"`, `data-tab-item`, `data-glass-pill`, `data-nav-link`. `BookmarksPage` carries `data-glass="toolbar"` on the selection toolbar. `styles/pwa/refraction.css` (unlayered, so it beats utilities) holds the liquid-glass rules; `styles/pwa/shell.css` the `--as-glass-*` variables and the phone `html`/`body` background.
- **Left for tasks 7 to 9:** done in task 9; see "Kept on purpose (task 9)".

## Kept on purpose (task 7)

- **New shared pieces:** `components/app/StandaloneScreen` (screen + brand + card; Login, NotFound and RequireAuth use it), `components/app/StatCard` (desktop stat cell), `components/ui/QuietLink` (old `as-link as-link--quiet`). Page classes are in `pages/<Page>.styles.ts`.
- **ShareTargetPage** moved in task 9 (`ios/auth.css` and `ios/home.css` are deleted).
- **LoginPage keeps `as-field`, `as-label`, `as-input`, `as-error`** (design-tokens `components.css`, still used by other pages). The desktop 36px / 14px sign-in input is `web:h-(--control-height-lg) web:text-[14px]` on the input.
- **Stat strip separators** are position rules (`last:`, `nth-2:`, `nth-[-n+2]:`) with `[border-right:0]` / `[border-bottom:…]` arbitrary properties, so the unset sides keep style `none` like the old shorthand.
- **`as-link--quiet:hover` was never in a media query**, so `QuietLink` underlines on hover for touch too.
- The shared page rules (`as-kicker`, `as-stack`, `as-section*`, `as-recent-*`, `as-empty-panel`, ...) moved in task 9: `ui/Section`, `ui/RecentList`, `StateViews`.

## Kept on purpose (task 8)

- **Library is split into `components/library/*`** (`Favicon`, `CoverImage` + `CoverLink`, `SelectBox` + `SelectCheckbox`, `TagList`, `FolderDot`, `FolderRail`, `LayoutToggle`, `GridSizeControl`, `BulkBar`, `SelectToolbar`, `BookmarkTable`, `BookmarkList`, `BookmarkCards`, `BookmarkGrid`, `LibraryEmpty`, `LibrarySearch`), each with a `*.styles.ts`. `BookmarksPage` keeps the state and handlers and passes them down; the DOM order is unchanged, because the style check keys elements by structural path. The page layout is `pages/BookmarksPage.styles.ts`. The dialogs and `SwipeRow` are folders under `components/dashboard/`.
- **History and Open tabs** use `ui/DataTable` since task 9.
- **ActionMenu's "⋯" carries `data-row-menu`** next to its `rowMenuTrigger` classes. Library containers restyle it with `[&_[data-row-menu]]:…` (card halo, 30px on touch, dim until the row is hovered or focused). Any hook that used to be a class is an attribute: `data-swipe-row` (SwipeRow root, for list separators), `data-select-toolbar` (the tab bar hides itself with `body:has([data-select-toolbar])`), `data-folder-dot` / `data-folder="inbox"` (Badge gap), `data-folder-name`, `data-vt` (layout morph).
- **`SwipeRow` has `grouped`, `rightColor="green"`, `leftColor="red"`.** The three other callers (History, Open tabs, Devices) set them; the old `.as-ephemeral .as-swipe__*` and `.as-devices__row .as-swipe__*` descendant rules are gone. A grouped row is transparent and turns opaque (`bg-bg-subtle`) while a swipe is open (`group-data-[state=…]/swipe:`).
- **Hover on cards and tiles** is `group/item` on the article: `web:hover:border-border-strong web:focus-within:…` and `web:group-hover/item:[transform:scale(1.02)]` on the cover. Tailwind wraps `hover:` in `@media (hover: hover)`; the old rules were not, so a touch laptop in the web layout now needs a real pointer for the hover edge.
- **Pressed selected row** (PWA list): `not-active:` on the selected fill keeps the old order, where the press highlight beat the selection fill.
- **Round checkbox on the PWA.** `SelectCheckbox look="round"` is the iOS circle; its touch size (22px) is `web:coarse:` only, because at ≤960px the 24px circle always won. Table checkboxes are `look="plain"` (16px, 22px on touch).
- **Folder rail** exists only at ≤960px, so its styles are unprefixed; the hidden "Folders" title keeps every computed value, and `top` stays as the unused sticky offset (the style check reads it).
- **Search field in the phone navigation bar** is `searchPill` (task 9); the library only adds the left padding for its icon.
- **Textarea in Edit bookmark** keeps the web dialog's 36px `height` (hidden by `min-height: 72px`), as the old cascade computed it.
- **Dialog forms keep `as-field`, `as-label`, `as-input`, `as-select`, `as-error`** (design-token package, as the sign-in form does).
- **Extra check used for this task.** The 74-shot baseline does not open select mode on the web, the 700px tablet, grid column counts, the empty state, Recently deleted, the folder forms or Edit bookmark. A throwaway script dumped computed styles for 80 such states (light and dark, 1280, 1000, 700, 390) before and after: no difference except the wall-clock width of relative times. `scripts/e2e-grid-columns.mjs` (read-only) asserts that 2 to 8 columns give that many grid tracks.

## Kept on purpose (task 9)

- **New shared pieces.** `ui/InsetList` rows are cva now (`insetRow`, `insetMain`, `insetLeading`, `insetText`, `insetTitle`, `insetSubtitle`, `insetTrailing`, `insetChevron`, `insetAccessory`; the tappable area carries `data-inset-main`), `ui/DataTable`, `ui/Section`, `ui/RecentList`, `ui/StatusDot`, `ui/IconTile`, `ui/IconButton`, `ui/Steps`, `ui/CopyRow`, `ui/SearchPill`, `ui/FormControl`, `FilterBar`'s `FilterSwitch`, `StateViews`' `EmptyPanel`; `components/ephemeral/*` (History and Open tabs on the phone), `components/devices/*`, `components/settings/SettingsSection`. Page layouts: `pages/ListPage.styles.ts`, `SettingsPage.styles.ts`, `DevicesPage.styles.ts`, `SearchPage.styles.ts`, `ShareTargetPage.styles.ts`, `MorePage.styles.ts`.
- **Stitched seam.** The bookmarklet (`bookmarklet`) and the pairing code (`pairingCode`) keep `border-dashed border-border-strong`; on the phone the bookmarklet only changes the edge colour to `border-glass-edge` (style stays dashed, as before).
- **Search pill.** `searchPill` is on the page's own `<input>` next to `as-input`; the slot wrapper in PageHeader only recolours an icon inside it (`pwa:[&_svg]:text-text-secondary`, a higher specificity than the icon's own colour, so the old `!important` is not needed). The ✕ of the search clear button is the `search-clear` utility in `styles/pwa/search.css` (a masked pseudo-element).
- **Form controls.** `as-input`, `as-select`, `as-field`, `as-label`, `as-error`, `as-input--search` and `as-switch` are the design-token package's classes (shared with the extension) and stay on the markup. What `app.css` added on top (13px on the web, 16px on touch, 36px / 14px in a dialog or sign-in panel) is `formControl()` (`web:in-data-large-controls:`; `data-large-controls` is on the Modal panel and the sign-in card). On a touch laptop the web 13px wins, as it did.
- **Dead at runtime, dropped.** The `max-width: 640px` stacked-table rules (`.as-table--stack`), the `max-width: 600px` single-column device row and `.as-library` at ≤960px: History, Open tabs and the paired-browser list render their wide markup only from 961px, and the phone has its own list.
- **`hover:` is wrapped in `@media (hover: hover)`** by Tailwind: the table row hover, the open-link hover and the icon-button hover no longer show on a touch-only device in the web layout (the old rules were not wrapped).
- **Descendant rules became props or classes at the call site.** `.as-ephemeral .as-inset__row` is `ephemeralRow`; `.as-ephemeral .as-inset__header` is `headerClassName` on `InsetList`; `.as-settings__section > .as-alert` is the alert's own `pwa:` glass; `.as-settings .as-steps` is `Steps framed`; `.as-devices__row` is `deviceInsetRow`.
- **Extra check used for this task.** The baseline does not cover empty and filtered History and Open tabs, the 700px and 1000px widths, the Settings sub routes, the search results and focused Cancel state, the revoke dialog, the share target states, or the pairing dialog. Throwaway scripts dumped computed styles for 252 such states (light and dark; 1280, 1000, 700, 390) and for the pairing dialog (with the pairing request mocked so nothing is written) before and after: no difference except the wall-clock width of relative times. `scripts/e2e-settings-sections.mjs` (read-only) opens every Settings route at 390 and 1280 and asserts no horizontal overflow and no console errors.

### What is left of the legacy CSS after task 9

- `styles/app.css` (91 lines): `html` scrollbar rules for the installed app, `body` min height, text-size-adjust, tap highlight and `touch-action` on controls, the `strong` / `b` semibold weight and `font-synthesis-weight`, the desktop (≥961px) density variables (`--control-*`, `--input-padding-x`) and the one-step-lighter font weights, and `--ease-spring`. All are global base rules or variables, not component styles.
- `styles/ios/theme.css` (68 lines): the iOS system colour remap at ≤960px (variables only, `--ios-*`, `--color-*`).
- Task 10 moves those into `theme/` and `pwa/` (base, density, iOS colours) and deletes both. It also updates `styles/glassFallback.test.ts`, which reads `ios/*.css` and needs at least one file there.

## Motion kept as CSS (task 4)

Everything gesture driven or spatial moved to `motion`. What is still CSS, and why:

| What | Where | Why |
|---|---|---|
| Spinner (`animate-spin`) and skeleton shimmer (`animate-shimmer`) | `theme/animation.css` | Infinite decorative loops, not gesture driven; a CSS animation is the cheapest way to run them. |
| Desktop count entrance (`AnimatedCount`, `animate-count-in`) | `theme/animation.css` | Moving it changed the at-rest pixels. The held CSS animation keeps the count on a compositor layer that decides how the whole content area's text is antialiased, and the visual check fast-forwards CSS animations but not a JS-driven one, so a count that re-renders just before a screenshot was caught mid-fade. Three `motion` versions failed the check; the 200 ms keyed fade has no gesture to follow. |
| Layout morph (table, list, cards, grid, column count) | `theme/view-transition.css` | The browser builds one View Transition pseudo-element per bookmark part and interpolates between two different layouts; a table row and a card cannot share a `layoutId`, hundreds of projection nodes would be heavy, and `motion` cannot target `::view-transition-group(*)`. |
| Static push/pop layer rules (names, stacking, shadow, UA crossfade off) | `pwa/view-transition.css` | Not motion; the push/pop movement itself is `motion` (`lib/navMotion.ts`). |
| `--ease-nav`, `--ease-spring-snappy` | `theme/animation.css` | Easings for the CSS transitions above and the shared switch thumb (`--ease-spring`, also used by the extension's token CSS). |
| Colour and opacity state transitions (hover, row highlight, bar-button fade, tab colour, sidebar collapse, card cover hover) | Tailwind `transition-*` / legacy files | Not spatial; CSS transitions retarget when interrupted. They move with their components in tasks 6 to 9. |

The visual check (`scripts/visual-baseline.mjs`) treats `animation-name` and
`animation-duration` like `transition-*` on elements that are animated on
either side: keyframes replaced by `motion` leave no CSS animation at rest.

## Task 10 result

- `app.css` and `styles/ios/` are gone. The web imports `@astralsync/design-tokens/tokens.css` (variables only). Element defaults are in `theme/base.css` (`@layer base`), desktop density and weights in `theme/density.css`, the iOS colour remap in `pwa/colors.css`, `visually-hidden` and `search-glyph` in `theme/utilities.css`.
- The installed-app scrollbar block of the old `app.css` was nested inside `html { }`, so it compiled to `html *` rules only: every element lost its scrollbar, `<html>` kept `scrollbar-gutter: stable`. `theme/base.css` reproduces exactly that; task 12 fixes it on purpose.
- The token package's `as-input`, `as-select`, `as-field`, `as-label`, `as-error`, `as-switch`, `as-visually-hidden` are no longer emitted: `ui/FormControl` (`formControl`, `controlBase`, `field`, `label`, `fieldError`), `FilterBar`'s `filterSwitchInput`, and the `visually-hidden` utility. The extension still uses the token package's classes.
