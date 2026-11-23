import { describe, expect, it } from "vitest";
import { buildComposedLensMap, buildLensMap, lensProfile } from "./liquidGlassMap";

const options = { width: 120, height: 60, radius: 30, bezel: 18 };

function at(data: Uint8ClampedArray, x: number, y: number, width = options.width) {
  const i = (y * width + x) * 4;
  return { r: data[i], g: data[i + 1], a: data[i + 3] };
}

describe("lensProfile", () => {
  it("is 0 inside, 1 at the rim, and grows monotonically", () => {
    expect(lensProfile(0)).toBe(0);
    expect(lensProfile(1)).toBe(1);
    expect(lensProfile(0.5)).toBeGreaterThan(lensProfile(0.25));
    expect(lensProfile(0.9)).toBeGreaterThan(lensProfile(0.5));
  });
});

describe("buildLensMap", () => {
  const map = buildLensMap(options);

  it("is opaque and has the right size", () => {
    expect(map).toHaveLength(options.width * options.height * 4);
    expect(at(map, 60, 30).a).toBe(255);
  });

  it("does not shift the middle", () => {
    const c = at(map, 60, 30);
    expect(Math.abs(c.r - 128)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.g - 128)).toBeLessThanOrEqual(1);
  });

  it("shifts the left edge to the right and the right edge to the left", () => {
    expect(at(map, 0, 30).r).toBeGreaterThan(200);
    expect(at(map, 119, 30).r).toBeLessThan(56);
  });

  it("shifts the top edge down and the bottom edge up", () => {
    expect(at(map, 60, 0).g).toBeGreaterThan(200);
    expect(at(map, 60, 59).g).toBeLessThan(56);
  });

  it("is stronger at the rim than deeper in", () => {
    expect(at(map, 0, 30).r).toBeGreaterThan(at(map, 8, 30).r);
  });

  it("copes with tiny and square boxes", () => {
    expect(buildLensMap({ width: 1, height: 1, radius: 0, bezel: 10 })).toHaveLength(4);
    expect(buildLensMap({ width: 40, height: 40, radius: 999, bezel: 999 })).toHaveLength(40 * 40 * 4);
  });
});

describe("buildComposedLensMap", () => {
  const outer = { width: 300, height: 60, radius: 30, bezel: 18 };
  const inner = { x: 100, y: 4, width: 52, height: 52, radius: 26, bezel: 14 };

  it("equals the outer map without an inner lens", () => {
    expect(buildComposedLensMap(outer)).toEqual(buildLensMap(outer));
  });

  it("bends at the inner lens rim, inside the otherwise neutral middle", () => {
    const plain = buildLensMap(outer);
    const composed = buildComposedLensMap(outer, inner);
    const i = (30 * 300 + 100) * 4; // left rim of the inner lens, mid height
    expect(Math.abs(plain[i] - 128)).toBeLessThanOrEqual(1);
    expect(composed[i]).toBeGreaterThan(190);
  });

  it("keeps the outer rim and ignores lenses outside the box", () => {
    const composed = buildComposedLensMap(outer, inner);
    const rim = (30 * 300 + 0) * 4;
    expect(composed[rim]).toBe(buildLensMap(outer)[rim]);
    expect(buildComposedLensMap(outer, { ...inner, x: 400 })).toEqual(buildLensMap(outer));
  });
});
