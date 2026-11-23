# Geist design steering

## Source of truth

`packages/design-tokens/tokens.json` is the only source of raw visual values.
`bun run build` in that package generates `raw.css`, `p3.css`,
`typography.css` (variables only) and `tailwind.css` (the Tailwind `@theme`
for type roles and breakpoints) from it; never hand-edit those four. The other
files in `src/` (`semantic.css`, `spacing.css`, `materials.css`, `motion.css`,
`base.css`, `components.css`, `index.css`, `tokens.css`) are written by hand
and must only reference the generated variables, never raw values.
`index.css` includes the element and `.as-*` component rules the extension
still uses; `tokens.css` is variables only, for the web app.
`bun run audit:tokens` checks that no raw colors appear outside the token
package, and that web class strings use neither the default Tailwind palette
nor arbitrary color values.

## Palette

- Use semantic variables: `--color-bg`, `--color-surface`, `--color-text`,
  `--color-text-secondary`, `--color-text-muted`, `--color-border`,
  `--color-border-subtle`, `--color-primary`, `--color-on-primary`,
  `--color-success`, `--color-danger`, `--color-warning`, `--color-link`.
- No raw hex colors in app CSS or components. Device badge colors are the only
  extension-specific values and must remain semantic equivalents.
- Primary action: solid `gray-1000` (white in dark mode), white text (black in
  dark mode). No purple gradients, glows, gradient text, or horror palette.
- Backgrounds are black/white with gray surfaces. Borders are hairlines, not
  heavy dividers.

## Type

- Geist Sans for UI and prose; Geist Mono for URLs, timestamps, codes, and
  tabular figures.
- Headings use tight negative tracking from the Geist scale; body copy stays at
  14–16px with 20–26px leading.
- Desktop (≥961px) weights are one step lighter than the Geist defaults (owner
  decision 2026-11-23): 300 body, 400 interactive and emphasis, 500 titles. Use
  the `--font-weight-*` tokens (as `web:font-*` utilities), never a literal
  weight. (The extension's small popup and options pages keep their own
  literal weights.)
- Do not introduce a serif or display face. Do not use all-caps tracked labels
  beyond the small kicker scale.
- Numbers in stats and tables use tabular figures.

## Space and shape

- Spacing uses `--space-*`; no arbitrary gaps when a token exists.
- Radii use `--radius-sm/md/lg/full`; controls are 6–8px, cards 10–12px.
- Cards are flat with a 1px border. Shadows only for dialogs/popovers.
- **Mobile (≤960px) uses the iOS glass system (owner-approved 2026-11-22);
  desktop (≥961px) stays Geist and flat.** On mobile: iOS system colors
  (systemBlue tint, systemGreen/Red for actions), glass on cards, grouped lists,
  chips, sheets, navigation bar and tab bar, and a soft ambient cover backdrop
  behind content. Written as `pwa:` utilities next to the `web:` ones in each
  component's `*.styles.ts` (owner decision 2026-11-23: one markup, two styles).
  Use only `--material-glass-*`, `--glass-*` and `--shadow-glass` tokens through
  the `glass-*` utilities in `web/src/styles/pwa/`; no raw colors. Every glass
  utility needs a solid fallback for no `backdrop-filter` and
  `prefers-reduced-transparency`, and `html.as-glass-lite` must downgrade blur.
  Motion is spring-based through the `motion` library (`web/src/lib/motion.ts`
  presets), interruptible, and only animates `transform` and `opacity`; reduced
  motion becomes a crossfade.
- Tables use 1px separators, generous row height, and no zebra stripes.

## The stitched seam

The Kiroween Frankenstein motif is limited to:

- a small notch in the brand mark;
- dashed borders on the bookmarklet and pairing code.

Sidebar dividers (under the wordmark, above the footer) are plain 1px solid
`--color-border` hairlines (owner decision 2026-11-23).

It is derived from border tokens. No stitches on body text, no gore, no textures,
no animated lightning.

## Motion

- Use short, functional transitions (120–220ms). Respect
  `prefers-reduced-motion`.
- Exception (owner decision 2026-11-23): a sliding selection pill may take
  `--duration-slide` (360ms) on the snappy spring (`PLAYED.snappy360` in
  `web/src/lib/motion.ts`), and a
  layout change may morph items with the View Transitions API over
  `--duration-morph` (320ms). Only `transform` and `opacity` move; reduced
  motion snaps the pill and cross-fades the layout.
- Loading uses a restrained spinner or skeleton, never a pulsing glow.
- The share success state may use a single check icon; no confetti.

## Accessibility

- Every interactive control has an accessible name. Icon-only buttons need
  `aria-label`.
- Focus rings use `--focus-ring`, visible on both themes.
- Dialogs trap focus via the shared modal, restore focus, and close on Escape.
- Toasts use a live region. Form errors connect via `aria-describedby` and
  `role="alert"`.
- Color is never the only signal: status dots pair with text, read-only rows pair
  with labels and action copy.
- Test at 390px width with no horizontal overflow.

## Copy

Plain, specific, and honest. Say “Inbox”, “Promote”, “Paired browser”, “Share
target”. Avoid growth language, fake counts, and “AI-powered” when no provider is
configured. The product’s voice is calm and technical.
