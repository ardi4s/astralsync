import tokensJson from "../../../packages/design-tokens/tokens.json";
import { describe, expect, it } from "vitest";
import { COVER_PALETTES, coverLabel, coverMesh, fitFontSize, hashString, isAddressName } from "./coverPlaceholder";
import { parseHex, type Rgb } from "./statusBar";

const tokens = tokensJson as { themes: Record<"light" | "dark", { colors: Record<string, string> }> };

function channels(theme: "light" | "dark", key: string): Rgb {
  const parsed = parseHex(tokens.themes[theme].colors[key] ?? "");
  if (!parsed) throw new Error(`${theme}.${key} is missing or not a hex colour`);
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

describe("coverMesh", () => {
  it("gives a site the same palette and mesh every time, whatever the case", () => {
    expect(coverMesh("Exness")).toEqual(coverMesh("Exness"));
    expect(coverMesh("Exness")).toEqual(coverMesh("exness"));
  });

  it("uses every palette, none of them rarely", () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 500; i += 1) {
      const palette = coverMesh(`site${i}`).palette;
      counts.set(palette, (counts.get(palette) ?? 0) + 1);
    }
    expect(counts.size).toBe(COVER_PALETTES.length);
    for (const count of counts.values()) expect(count).toBeGreaterThan(50);
  });

  it("builds four blobs over the palette base and takes the text colour from the same palette", () => {
    const mesh = coverMesh("Google");
    expect(mesh.background.match(/radial-gradient/g)).toHaveLength(4);
    expect(mesh.background).toContain(`var(--geist-cover-${mesh.palette}-base)`);
    expect(mesh.color).toBe(`var(--geist-cover-${mesh.palette}-fg)`);
  });

  it("keeps every blob inside the box", () => {
    for (const name of ["a", "Exness", "10.27.3.228", "ünïcode", "x".repeat(60)]) {
      for (const [, x, y] of coverMesh(name).background.matchAll(/at (\d+)% (\d+)%/g)) {
        expect(Number(x)).toBeLessThan(100);
        expect(Number(y)).toBeLessThan(100);
      }
    }
  });

  it("spreads blobs differently for different names", () => {
    expect(coverMesh("Octafx").background).not.toBe(coverMesh("Vtms").background);
  });
});

describe("cover palette tokens", () => {
  const stops = ["base", "1", "2", "3", "4"];

  describe.each(["light", "dark"] as const)("%s theme", (theme) => {
    it.each(COVER_PALETTES)("every stop of %s keeps 3:1 against its text colour (large heavy text)", (palette) => {
      const fg = channels(theme, `cover-${palette}-fg`);
      for (const stop of stops) {
        expect(ratio(channels(theme, `cover-${palette}-${stop}`), fg), `${palette}-${stop}`).toBeGreaterThanOrEqual(3);
      }
    });
  });
});

describe("hashString", () => {
  it("is stable and an unsigned 32 bit number", () => {
    expect(hashString("exness")).toBe(hashString("exness"));
    expect(hashString("exness")).toBeGreaterThanOrEqual(0);
    expect(hashString("exness")).toBeLessThan(2 ** 32);
    expect(hashString("a")).not.toBe(hashString("b"));
  });
});

describe("isAddressName", () => {
  it("recognises IPv4 and IPv6 and nothing else", () => {
    expect(isAddressName("10.27.3.228")).toBe(true);
    expect(isAddressName("127.0.0.1")).toBe(true);
    expect(isAddressName("::1")).toBe(true);
    expect(isAddressName("Exness")).toBe(false);
    expect(isAddressName("Ardi4s")).toBe(false);
    expect(isAddressName("Nas")).toBe(false);
  });
});

describe("coverLabel", () => {
  it("prefers the site name from the server", () => {
    expect(coverLabel("Exness", "https://my.exness.com/")).toBe("Exness");
  });

  it("falls back to the host, then to a dash", () => {
    expect(coverLabel("", "https://www.example.com/a")).toBe("example.com");
    expect(coverLabel(undefined, "https://example.org/")).toBe("example.org");
    expect(coverLabel("  ", "not a url")).toBe("–");
  });
});

describe("fitFontSize", () => {
  it("fills the width", () => {
    // A name 300px wide at 100px, in a 150px box: half the size.
    expect(fitFontSize(150, 400, 300, false)).toBeCloseTo(50);
  });

  it("does not outgrow the height", () => {
    expect(fitFontSize(150, 60, 100, false)).toBeCloseTo(48);
  });

  it("keeps an address small and never below the floor", () => {
    expect(fitFontSize(300, 200, 100, true)).toBe(22);
    expect(fitFontSize(20, 200, 1000, false)).toBe(10);
  });

  it("survives an empty measurement", () => {
    expect(fitFontSize(150, 100, 0, false)).toBe(10);
    expect(fitFontSize(0, 100, 100, false)).toBe(10);
  });
});
