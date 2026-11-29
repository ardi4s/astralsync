/**
 * The one material of the phone's floating chrome: the navigation-bar capsules at the
 * top, the tab bar, its compact form and the round Search button. They are different
 * sizes but the same glass, so they share these classes and nothing else sets a fill,
 * a border or a shadow on them. (The lens refraction that sits on top is also the same
 * for all four: see styles/pwa/refraction.css.)
 *
 * - `floatingGlass`: clear glass fill (`glass-floating`, the same with or without the lens), 1px glass edge, the float shadow.
 *   The shadow is the same at rest and while content scrolls under it (owner decision 2026-11-29: the
 *   deeper shadow on scroll read as the chrome getting heavier).
 *
 * The top capsules are empty until a page fills them, so PageHeader.styles.ts writes the
 * same list with `not-empty:` in front of every class; a test keeps the two identical.
 */
export const floatingGlass = ["glass-floating border border-solid border-glass-edge shadow-float"];
