import tokensJson from "../../../packages/design-tokens/tokens.json";
import { describe, expect, it } from "vitest";
import { blend, parseHex, type Rgb } from "../lib/statusBar";

/**
 * Contrast and visibility budget for the mobile glass material, computed from
 * tokens.json (the only colour source). Layers, bottom to top:
 *   cover (worst case: black in light, white in dark) -> backdrop scrim ->
 *   glass fill -> text.
 * The no-cover fallback is the ios-backdrop-fallback gradient under the same scrim.
 */
const tokens = tokensJson as { themes: Record<"light" | "dark", { colors: Record<string, string> }> };

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
const MIN_TEXT = 4.5;
/** Glass must differ from the backdrop under it by at least this much (0-255). */
const MIN_SEPARATION = 10;

function color(theme: "light" | "dark", key: string) {
  const parsed = parseHex(tokens.themes[theme].colors[key] ?? "");
  if (!parsed) throw new Error(`${theme}.${key} is not a hex colour`);
  return parsed;
}

function over(base: Rgb, theme: "light" | "dark", key: string): Rgb {
  const { rgb, alpha } = color(theme, key);
  return blend(base, rgb, alpha);
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

export function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const glassKeys = ["ios-glass-regular", "ios-glass-thick", "ios-glass-thin", "ios-glass-chrome"];
const textKeys = ["ios-label", "ios-text-secondary", "ios-text-muted"];

/**
 * `ios-glass-clear` is only used by the tab bar on Chromium (capsule, search and
 * selected pill). Its labels switch to the primary label colour there, so only
 * that colour is budgeted; navigation-bar buttons keep the denser thin glass.
 */
describe.each(["light", "dark"] as const)("%s clear glass text contrast", (theme) => {
  const backdrop = over(theme === "light" ? BLACK : WHITE, theme, "ios-backdrop-scrim");
  for (const text of ["ios-label"]) {
    it(`${text} on ios-glass-clear is at least ${MIN_TEXT}:1`, () => {
      const surface = over(backdrop, theme, "ios-glass-clear");
      expect(ratio(over(surface, theme, text), surface)).toBeGreaterThanOrEqual(MIN_TEXT);
    });
  }
});

describe.each([
  ["light", BLACK],
  ["dark", WHITE],
] as const)("%s glass text contrast over the worst-case cover", (theme, worstCover) => {
  const backdrop = over(worstCover, theme, "ios-backdrop-scrim");

  for (const glass of glassKeys) {
    for (const text of textKeys) {
      it(`${text} on ${glass} is at least ${MIN_TEXT}:1`, () => {
        const surface = over(backdrop, theme, glass);
        const label = over(surface, theme, text);
        expect(ratio(label, surface)).toBeGreaterThanOrEqual(MIN_TEXT);
      });
    }
  }
});

describe.each(["light", "dark"] as const)("%s glass is visible without covers", (theme) => {
  for (const stop of ["ios-backdrop-fallback-top", "ios-backdrop-fallback-bottom"]) {
    it(`regular glass separates from the ${stop} backdrop`, () => {
      const backdrop = over(color(theme, stop).rgb, theme, "ios-backdrop-scrim");
      const surface = over(backdrop, theme, "ios-glass-regular");
      const delta = Math.max(...surface.map((c, i) => Math.abs(c - backdrop[i])));
      expect(delta).toBeGreaterThanOrEqual(MIN_SEPARATION);
    });
  }
});
