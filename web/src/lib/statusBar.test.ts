import { describe, expect, it } from "vitest";
import { averageRgb, blend, parseHex, saturate, toHex } from "./statusBar";

describe("statusBar colour helpers", () => {
  it("parses 3, 6 and 8 digit hex", () => {
    expect(parseHex("#fff")).toEqual({ rgb: [255, 255, 255], alpha: 1 }); // token-exception: test data
    expect(parseHex("#000000a8")?.alpha).toBeCloseTo(168 / 255); // token-exception: test data
    expect(parseHex("red")).toBeNull();
  });

  it("blends a scrim over a colour", () => {
    expect(blend([200, 100, 0], [0, 0, 0], 0.5)).toEqual([100, 50, 0]);
    expect(blend([10, 20, 30], [255, 255, 255], 0)).toEqual([10, 20, 30]);
  });

  it("leaves greys unchanged when saturating", () => {
    expect(saturate([128, 128, 128], 1.5)).toEqual([128, 128, 128]);
    const [r, , b] = saturate([200, 100, 100], 1.5);
    expect(r).toBeGreaterThan(200);
    expect(b).toBeLessThan(100);
  });

  it("averages pixels and formats hex", () => {
    expect(averageRgb(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]))).toEqual([128, 128, 128]);
    expect(toHex([0, 113, 227])).toBe("#0071e3"); // token-exception: test data
  });
});

describe("theme-color selection", () => {
  it("uses the computed page background, trimmed", async () => {
    const { pickThemeColor } = await import("./statusBar");
    expect(pickThemeColor(" #f2f2f7 ", "#fff")).toBe("#f2f2f7"); // token-exception: test data
  });

  it("falls back while the variable is empty", async () => {
    const { pickThemeColor } = await import("./statusBar");
    expect(pickThemeColor("", "#000")).toBe("#000"); // token-exception: test data
    expect(pickThemeColor("   ", "#000")).toBe("#000"); // token-exception: test data
    expect(pickThemeColor(undefined, "")).toBe("");
  });

});
