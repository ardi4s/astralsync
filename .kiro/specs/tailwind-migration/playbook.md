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
- The page row of the Settings theme switch keeps `as-settings__segment-row`;
  its full-width rule for the control moved to the call site (`pwa:w-full`).
- Legacy classes that components still emit on purpose are listed in each
  `*.styles.ts` header (`as-dialog__panel`, `as-dialog__backdrop`, `as-row-menu`,
  `as-icon-button`, `as-inset__*` row parts, `as-visually-hidden`). Tasks 8 and 9
  remove the page-owned ones. Task 4 removed the motion ones (`as-press*`,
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
