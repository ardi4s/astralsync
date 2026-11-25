import tokensJson from "../../../packages/design-tokens/tokens.json";
import { describe, expect, it } from "vitest";
import { blend, parseHex, type Rgb } from "../lib/statusBar";

/**
 * Contrast budget for the phone palette (≤960px), computed from tokens.json.
 * Yellow and green are fills, always with their paired `on-*` colour on top.
 * Blue has two roles: `phone-blue-text` is small text on the page, so it needs
 * 4.5:1; `phone-blue` is a button fill with white text.
 *
 * Owner decision 2026-11-24: the button fill is Apple's systemBlue (the
 * phone-blue token) rather than a darker blue that would reach 4.5:1. White on it
 * is about 4.0:1 in light and 3.7:1 in dark, so it only meets the 3:1 floor for
 * large or bold text and UI components. Button labels must stay 16px or larger at
 * weight 600 or more. Do not use `phone-blue` as the colour of small text.
 */
const tokens = tokensJson as { themes: Record<"light" | "dark", { colors: Record<string, string> }> };

function channels(theme: "light" | "dark", key: string): Rgb {
  const parsed = parseHex(tokens.themes[theme].colors[key] ?? "");
  if (!parsed) throw new Error(`${theme}.${key} is not a hex colour`);
  return parsed.rgb;
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(["light", "dark"] as const)("%s phone palette contrast", (theme) => {
  it("ink on the yellow fill is at least 7:1", () => {
    expect(ratio(channels(theme, "phone-on-yellow"), channels(theme, "phone-yellow"))).toBeGreaterThanOrEqual(7);
  });

  it("ink on the green fill is at least 7:1", () => {
    expect(ratio(channels(theme, "phone-on-green"), channels(theme, "phone-green"))).toBeGreaterThanOrEqual(7);
  });

  it("blue text on the page is at least 4.5:1", () => {
    expect(ratio(channels(theme, "phone-blue-text"), channels(theme, "ios-system-background"))).toBeGreaterThanOrEqual(4.5);
  });

  it("blue text on the field fill is at least 4.5:1", () => {
    expect(ratio(channels(theme, "phone-blue-text"), channels(theme, "phone-fill"))).toBeGreaterThanOrEqual(4.5);
  });

  it("white on the blue fill meets the 3:1 floor for large or bold text", () => {
    expect(ratio(channels(theme, "phone-on-blue"), channels(theme, "phone-blue"))).toBeGreaterThanOrEqual(3);
  });

  it("the blue tint is a translucent fill, not an opaque one", () => {
    const parsed = parseHex(tokens.themes[theme].colors["phone-blue-tint"] ?? "");
    expect(parsed?.alpha).toBeLessThan(0.5);
    expect(parsed && blend(channels(theme, "ios-system-background"), parsed.rgb, parsed.alpha)).toBeTruthy();
  });
});
