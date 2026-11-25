/**
 * The one material of the phone's floating chrome: the navigation-bar capsules at the
 * top, the tab bar, its compact form and the round Search button. They are different
 * sizes but the same glass, so they share these classes and nothing else sets a fill,
 * a border or a shadow on them. (The lens refraction that sits on top is also the same
 * for all four: see styles/pwa/refraction.css.)
 *
 * - `floatingGlass`: clear glass fill (`glass-floating`, the same with or without the lens), 1px glass edge, the float shadow.
 * - `deepShadow`: a layer behind the glass that fades in (opacity only) once content has
 *   scrolled under it (`data-scrolled="true"`), so the shadow deepens.
 *
 * The element needs `relative` (or fixed/absolute) and `rounded-*` for the layer to follow.
 * The top capsules are empty until a page fills them, so PageHeader.styles.ts writes the
 * same list with `not-empty:` in front of every class; a test keeps the two identical.
 */
export const deepShadow = [
  "after:pointer-events-none after:absolute after:inset-0 after:-z-1 after:rounded-[inherit] after:content-['']",
  "after:opacity-0 after:shadow-float-deep after:transition-opacity after:duration-(--duration-overlay) after:ease-standard",
  "motion-reduce:after:transition-none data-[scrolled=true]:after:opacity-100",
];

export const floatingGlass = [
  "glass-floating border border-solid border-glass-edge shadow-float",
  ...deepShadow,
];
