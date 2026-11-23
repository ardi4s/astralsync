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
   - Transitions that the PWA takes from `as-press` / `ios/motion.css`: scope
     them `web:` until task 4 replaces motion, or the PWA press breaks.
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
   still needed by a not-yet-migrated owner (`as-press` until task 4), and say
   so in a comment.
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
- `NavBarButton` adds the opacity transition on the web only: on the PWA
  `as-press--bar` owns it until task 4. The ActionMenu navigation-bar trigger has
  no press class, so it asks for the transition at every width.
- The page row of the Settings theme switch keeps `as-settings__segment-row`;
  its full-width rule for the control moved to the call site (`pwa:w-full`).
- Legacy classes that components still emit on purpose are listed in each
  `*.styles.ts` header (`as-press`, `as-press--bar`, `as-press--row`,
  `as-slide-pill`, `as-skeleton--shimmer`, `as-spin`, `as-copy-button*`,
  `as-status-button*`, `as-roll*`, `as-count`, `as-dialog__panel`,
  `as-dialog__backdrop`, `as-popover`, `as-menu__item`, `as-row-menu`,
  `as-icon-button`, `as-inset__*` row parts, `as-visually-hidden`). Task 4 removes
  the motion ones; tasks 8 and 9 the page-owned ones.
