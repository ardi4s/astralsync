/**
 * Optional refraction for the floating glass chrome. `backdrop-filter` with an
 * SVG `url()` filter only renders in Chromium; WebKit and Gecko either ignore it
 * or can accept the syntax without drawing it, so the check below also requires a
 * Chromium engine. Everything else keeps the plain blur from materials.css.
 */

export const REFRACTION_FILTER_ID = "as-lens-probe";
export const REFRACTION_CLASS = "as-refract";

type Brands = { userAgentData?: { brands?: { brand: string }[] } };

export function isChromiumEngine(nav: Brands | undefined): boolean {
  const brands = nav?.userAgentData?.brands;
  return Array.isArray(brands) && brands.some(({ brand }) => brand === "Chromium");
}

/** True when the engine renders `backdrop-filter: url(#id)` and the user allows it. */
export function supportsRefraction(
  nav: Brands | undefined = typeof navigator === "undefined" ? undefined : (navigator as Brands),
  css: Pick<typeof CSS, "supports"> | undefined = typeof CSS === "undefined" ? undefined : CSS,
): boolean {
  if (!isChromiumEngine(nav) || !css) return false;
  return css.supports("backdrop-filter", `url(#${REFRACTION_FILTER_ID})`);
}
