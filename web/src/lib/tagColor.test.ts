import tokensJson from "../../../packages/design-tokens/tokens.json";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TAG_HUES, tagHue } from "./tagColor";
import { parseHex, type Rgb } from "./statusBar";

const tokens = tokensJson as { themes: Record<"light" | "dark", { colors: Record<string, string> }> };

function channels(theme: "light" | "dark", key: string): Rgb {
  const parsed = parseHex(tokens.themes[theme].colors[key] ?? "");
  if (!parsed) throw new Error(`${theme}.${key} is missing`);
  return parsed.rgb;
}
function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr! + 0.7152 * lg! + 0.0722 * lb!;
}
function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("tagHue", () => {
  it("is the same for the same tag, whatever the case or spaces", () => {
    expect(tagHue("design")).toBe(tagHue(" Design "));
  });

  it("spreads tags over every hue", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) seen.add(tagHue(`tag${i}`));
    expect(seen.size).toBe(TAG_HUES.length);
  });

  it("never picks red or gray", () => {
    expect(TAG_HUES).not.toContain("red");
    expect(TAG_HUES).not.toContain("gray");
  });
});

describe.each(["light", "dark"] as const)("%s tag colours", (theme) => {
  it.each(TAG_HUES)("%s ink on its fill is at least 4.5:1 (12px text)", (hue) => {
    expect(ratio(channels(theme, `${hue}-900`), channels(theme, `${hue}-200`))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("theme wiring", () => {
  it("defines a fill and an ink utility for every hue", () => {
    const css = readFileSync(fileURLToPath(new URL("../styles/theme/colors.css", import.meta.url)), "utf8");
    for (const hue of TAG_HUES) {
      expect(css).toContain(`--color-tag-${hue}: var(--geist-${hue}-200);`);
      expect(css).toContain(`--color-on-tag-${hue}: var(--geist-${hue}-900);`);
    }
  });
});
