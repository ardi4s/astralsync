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
- **Phone palette (≤960px, owner decision 2026-11-24).** Pages are pure white
  and pure black. Colour lives only in components, as fills with a paired `on-*`
  colour on top, never as text or icon colour: blue (`phone-blue`, Apple
  systemBlue) for actions, links and the selected tab; yellow (`phone-yellow`)
  for what needs a look, such as the Stash badge and the selected filter; green
  (`phone-green`) for data moving between planes, such as Synced (the Keep button on History and Tabs rows is a quiet grey capsule with a bookmark-plus icon instead, owner decision 2026-11-29: a list of green buttons is too loud, and a diagonal arrow reads as "open");
  red only for delete. Link text uses `phone-blue-text`, which reaches 4.5:1.
  White on the `phone-blue` fill is about 4.0:1 in light and 3.7:1 in dark, so
  button labels stay 16px or larger at weight 600 or more
  (`phonePalette.test.ts` holds the budget). No gradients, no tinted pages, with
  one exception below.
- **Tag colours (web and phone, owner decision 2026-11-25).** Every tag wears one
  Geist hue, picked from a hash of its name (`web/src/lib/tagColor.ts`, the same
  function in `extension/src/lib/tagColor.ts`), so a tag has one colour on every
  screen: fill `<hue>-200`, ink `<hue>-900` (`--color-tag-*` / `--color-on-tag-*`,
  at least 4.5:1 in both themes, `tagColor.test.ts`). Hues: blue, purple, pink,
  amber, green, teal; never red (delete) or gray (neutral). Tags are content, so
  this is the one place soft colour appears on the phone besides covers. Use
  `TagBadge` or `tagTone`, never a neutral `Badge`, for a tag.
- **Cover placeholder (phone, owner decision 2026-11-25).** A bookmark with no cover
  image (none found, the site unreachable from the server, or the image fails to load)
  still gets a cover area, so every card and tile in the Card and Grid layouts is the
  same size. It shows the site's name (`siteName` from the server: the registrable
  domain from the public suffix list, "Exness" for `my.exness.com`) in Geist 800 with
  tight tracking, bottom left, sized to fill the width with 10px of padding; an IP
  address is kept as it is, in Geist Mono 700, at most 22px. Behind it is a vibrant
  mesh gradient: four radial blobs over a base colour from one of five palettes
  (`cover-{blue,sunset,green,violet,coral}-*` in `tokens.json`). The palette and the
  blob positions come from a hash of the name, so a site always looks the same. These
  colours are decoration on content, like a cover photo: they carry no status meaning
  and are never used for controls, text elsewhere or pages. Every stop keeps at least
  3:1 against its palette's text colour (`coverPlaceholder.test.ts`). The web (≥961px)
  keeps its quiet icon box. Known limit: a domain whose suffix is not on the public
  suffix list but acts like one (`home.example.qzz.io`) shows the suffix ("Qzz").

## Type

- Geist Sans for UI and prose. Geist Mono only for hosts and URLs, codes, and
  small technical details such as the version (owner decision 2026-11-29). A line of
  words under a title is never mono.
- Headings use tight negative tracking from the Geist scale; body copy stays at
  14–16px with 20–26px leading.
- **Desktop sizes (owner request 2026-11-30).** At ≥961px there are four type sizes, as roles:
  `text-title` 24/32, `text-heading` 16/24, `text-ui` 13/20 (body, controls, rows, inputs; `text-ui-sm`
  is the same on the desktop) and `text-meta` 12/16 (`text-meta-lg` likewise). The roles are variables:
  `theme/type.css` holds the phone value (the old 14/20, 13/18, 12/16 and so on, so the phone is
  unchanged) and `theme/density.css` the desktop value. Use a role, never `text-[Npx]`. Every control
  (button, input, select, chip, toggle, menu trigger) is 32px high with 12px side padding:
  `--control-height-sm/md/lg` share one value on the desktop. `styles/density.test.ts` holds both.
- Desktop (≥961px) weights are one step lighter than the Geist defaults (owner
  decision 2026-11-23): 300 body, 400 interactive and emphasis, 500 titles. Use
  the `--font-weight-*` tokens (as `web:font-*` utilities), never a literal
  weight. (The extension's small popup and options pages keep their own
  literal weights.)
- Do not introduce a serif or display face. Do not use all-caps tracked labels
  beyond the small kicker scale.
- **Phone hierarchy (≤960px, owner decision 2026-11-24: Geist only, no display
  face).** Flat type is the failure to avoid, so the phone leans on contrast of
  weight and size inside one family. Roles in `tokens.json`: `phone-title` 40/40
  at 800, `phone-detail` 32/34 at 800, `phone-section` 22/26 at 700,
  `phone-row` 16/21 at 600, `phone-bar-title` 17/22 at 600 (the small title in the navigation bar, as an iOS inline title), `phone-copy` 17/26 at 400, `phone-meta` 13/18 at 400,
  and `phone-stat` (Geist Mono, 34/36 at 500, tabular) for the stat row. Weights
  700 and 800 exist only on the phone (`font-bold`, `font-heavy`); desktop does
  not use them. Hosts, URLs and the version are Geist Mono (counts and times still are in places; see the owner decision above). Do not set every
  secondary line in the same grey: meta is `text-text-secondary`, hosts are mono.
- Numbers in stats and tables use tabular figures.

## Space and shape

- Spacing uses `--space-*`; no arbitrary gaps when a token exists.
- Radii use `--radius-sm/md/lg/full`; controls are 6–8px, cards 10–12px.
- Cards are flat with a 1px border. Shadows only for dialogs/popovers.
- **Mobile (≤960px) is a floating-glass system (owner-approved 2026-11-22,
  reworked 2026-11-24); desktop (≥961px) stays Geist and flat.** The reference is
  `docs/mockups/phone-screens-full.html`. Rules:
  - Two layers. Content (rows, folders) is flat on the page: no glass, **no hairlines
    or table rules** between rows, in the stat row or in forms. The one exception is the
    bookmark card (Library Card and Grid layouts, the Home Stash): one soft filled squircle
    (`bg-card`, barely off the page colour) with the cover flush on top and the title and
    host below, lifted by an iOS-style shadow (`shadow-card`), never a border. It is built
    in two layers (`web/src/components/library/CardSurface`) because a WebKit mask clips an
    outer shadow. Spacing and the scroll-edge blur separate things.
  - Only the functional layer floats and is glass: navigation-bar capsules, the
    tab bar with its separate search circle, the selection toolbar, sheets, menus,
    alerts and toasts. Never glass on glass.
  - Every control is a capsule (`rounded-full`): buttons, chips, badges, fields,
    segmented controls. Large shapes use the radius scale: cover 24 to 40, sheet
    56, device 64, with corners concentric to the one outside. Large shapes are
    squircles on every phone (the owner prefers the Android look on iPhone too): `corner-squircle`
    is `corner-shape: squircle` in Chromium and, in WebKit, a 9-slice mask of a squircle-cornered
    square with the circular radius zeroed (`web/src/styles/pwa/shape.css`). A mask clips outer
    shadows, so shapes with a shadow (sheets, menus, toasts) use `corner-squircle-native`, which is
    still a plain radius in WebKit. Never on a capsule (it turns a 999px radius into a rounded square).
  - Floating means inset from the screen edge, one float shadow that stays the same
    while content scrolls under it, and the tab bar minimises to its active tab when
    scrolling down. Chrome fades in with `transform` and `opacity` only.
  - The navigation-bar capsules, the tab bar (and its compact form) and the round Search
    button are one material, not four lookalikes: they share the classes in
    `web/src/components/app/FloatingGlass/FloatingGlass.styles.ts` (glass fill, glass edge,
    `shadow-float`, the same at rest and while content scrolls under, owner decision 2026-11-29). Do not give one of
    them its own fill or shadow; `FloatingGlass.styles.test.ts` fails if they drift. The lens
    refraction is the same for all four too: the physical lens in `web/src/lib/liquidGlass.ts`
    (Snell's law, specular rim, a 1px blur before the bend, scale ratio 0.5). The selection toolbar and menus keep a
    gentler lens and a denser fill because they hold text.
  - Fields (inputs, selects, tag editors) inside a glass sheet are a see-through fill (`bg-ios-fill-tertiary`) with the glass edge, never an opaque slab; `Modal` marks its panel `data-glass-panel` and `FormControl`/`TagInput` react to it. No blur on a field: a field is glass on glass, which the rule above forbids.
  - Choosing a folder uses `FolderSelect` (`components/ui/FolderSelect`), never a native `<select>`: the system's full-screen list of "A / B / C" paths is unusable in a big vault. It opens an indented tree under the field (a search field past 7 rows, flat results with their path while searching), rows 44px on the phone, the list at most 40% of the screen height. Escape closes the list and not the sheet around it. Tags use `TagInput`, which shows the vault's tags as tappable chips under the field (every tag, most used first, narrowed by what is typed; the box shows about five rows, 6px apart both ways, and scrolls inside itself), never a `<datalist>`: the system suggestion list is unreliable on Android.
  - The sign-in page (owner request 2026-11-29) follows the shadcn login pattern with Geist on every width: a muted page, the brand tile above one bordered card with a soft shadow, fields and a full-width black button with the Geist control radius (`--radius-sm`, the `input` and `button` tokens) through `[data-flat-controls]` on the form, never a radius of its own. It is outside the app, so the phone's capsule and blue-primary rules do not apply there (`pages/LoginPage.styles.ts`).
- Toasts on the phone are one centred capsule (clear glass, icon then one line, no dismiss button) above the tab bar; on the web they stay flat cards at the bottom right (`lib/toast.styles.ts`).
  - Phone buttons have 20px side padding (24px large) and wrap a long label inside the capsule (`Button.styles.test.ts`).
  - Bottom sheets (`Modal`, also the phone's action menus) wear the same clear glass
    (`glass-floating`, glass edge) with their own deeper shadow and no lens; alerts and menu
    popovers keep the denser `glass-thick` because they are mostly text. A phone sheet does not
    dim the page behind it (the backdrop only catches the dismiss tap); an alert still does.
    `Modal.styles.test.ts` holds it.
  - Browser chips (`components/app/BrowserChips`, same look as the Search scope chips) filter
    History, Open tabs, Library and Search by paired browser (`?device=`). Data comes from
    `deviceId`/`deviceName` on history, tabs and bookmarks (`lib/browserFilter.ts`); a bookmark's
    browser is the one that first saved it, and the dashboard's own are the "Vault".
  - Use `--material-glass-*`, `--glass-*` and `--shadow-glass` tokens through the
    `glass-*` utilities in `web/src/styles/pwa/`; no raw colors. Every glass
    utility needs a solid fallback for no `backdrop-filter` and
    `prefers-reduced-transparency`, and `html.as-glass-lite` must downgrade blur.
    The lens refraction is Chromium-only and falls back to plain blur elsewhere.
  - Written as `pwa:` utilities next to the `web:` ones in each component's
    `*.styles.ts` (one markup, two styles). Motion is spring-based through the
    `motion` library (`web/src/lib/motion.ts`), interruptible, and only animates
    `transform` and `opacity`; reduced motion becomes a crossfade.
- Tables (desktop) use 1px separators, generous row height, and no zebra stripes.
  The phone has no rules at all (see above).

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
- **Motion scale (owner request 2026-11-29).** One vocabulary for web and phone:
  `--motion-micro` 120ms (press, hover), `--motion-fast` 200ms (reveals, entrances,
  dialogs), `--motion-base` 300ms (list glides, theme cross-fade), `--motion-slow`
  450ms (reserved for pages and modals that need it), on `--ease-out`. `MOTION` in
  `web/src/lib/motion.ts` mirrors them (`motion.test.ts`). The older `--duration-*`
  values and the springs stay as they are: existing motion keeps its timing.
- Same timing, two feels. Web: restrained tweens, 6px of travel, a 2% press dip, a
  1px hover lift with `shadow-raised` on cards and tiles. Phone: the springs
  (`SPRINGS`/`PLAYED`), 8px of travel, the 0.96 press scale.
- Entrances: the page on a web route change (`lib/pageEnter.ts`; the phone keeps its
  push/pop), rows on first mount (`data-appear`, `lib/rowAppear.ts`: web 30ms apart,
  at most 10 rows; phone 24ms, 7 rows; rows below the fold do not animate), content
  that replaces a skeleton fades in, the boot shell fades out over the app
  (`lib/bootFade.ts`), covers fade in once loaded, headings and stat cards below the
  fold rise when scrolled to (`data-reveal`, `lib/scrollReveal.ts`).
- Lists that change (filter, sort, delete, new data) glide with FLIP (`data-flip`,
  `lib/listMotion.ts`): rows that stay move, new ones rise in, leaving ones fade as
  inert copies. Only rows near the viewport are measured, and each kind is capped.
- Every single-choice control shows its selection as one highlight that slides
  (`SlidingPill` + `useSlidingIndicator`, `PLAYED.snappy360`; the extension uses a CSS
  pill on `--duration-slide`): sidebar, tab bar, chips, layout toggle, segmented
  controls, the extension's tabs and Sync direction. Never repaint the chosen item
  itself; it stays transparent so the pill shows through. Content does not slide: after a
  chip press or a tab switch the rows reveal one by one (`requestListReveal`).
- The theme switch cross-fades the page with a View Transition (`lib/themeFade.ts`),
  never a transition on every element (that cost a style recalc on every scroll frame).
- Nothing waits on an animation: content is clickable throughout, and reduced motion
  makes every entrance instant.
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

Plain, specific, and honest. Say “Stash”, “Keep”, “Paired browser”, “Share
target”. Avoid growth language, fake counts, and “AI-powered” when no provider is
configured. The product’s voice is calm and technical.
