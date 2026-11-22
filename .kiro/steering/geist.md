# Geist design steering

## Source of truth

`packages/design-tokens/tokens.json` is the only visual source. Generate
`raw.css`, `p3.css`, `typography.css`, `semantic.css`, `spacing.css`,
`materials.css`, `motion.css`, `base.css`, `components.css`, and `index.css` with
`bun run build` in that package. Never hand-edit generated CSS.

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
  behind content. Use only `--material-glass-*`, `--glass-*` and `--shadow-glass`
  tokens from `materials.css`/`ios/theme.css`; no raw colors. Every glass rule
  needs a solid fallback for no `backdrop-filter` and
  `prefers-reduced-transparency`, and `html.as-glass-lite` must downgrade blur.
  Motion is spring-based (`ios/motion.css`), uses view-transition push/pop and
  only animates `transform` and `opacity`; reduced motion becomes a crossfade.
- Tables use 1px separators, generous row height, and no zebra stripes.

## The stitched seam

The Kiroween Frankenstein motif is limited to:

- a dashed horizontal seam under the wordmark and at the sidebar footer;
- a small notch in the brand mark;
- dashed borders on the bookmarklet and pairing code.

It is derived from border tokens. No stitches on body text, no gore, no textures,
no animated lightning.

## Motion

- Use short, functional transitions (120–220ms). Respect
  `prefers-reduced-motion`.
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
