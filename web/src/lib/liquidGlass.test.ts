import { describe, expect, it } from "vitest";
import {
  buildDisplacementMap,
  buildPhysicalLens,
  buildSpecularMap,
  glassParams,
  maxShift,
  refractionProfile,
  squircleHeight,
} from "./liquidGlass";

const px = (data: Uint8ClampedArray, w: number, x: number, y: number) => {
  const i = (y * w + x) * 4;
  return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
};

describe("squircleHeight", () => {
  it("is 0 at the outer edge, 1 inside, and rises monotonically", () => {
    expect(squircleHeight(0)).toBeCloseTo(0, 5);
    expect(squircleHeight(1)).toBeCloseTo(1, 5);
    let last = -1;
    for (let i = 0; i <= 20; i++) {
      const value = squircleHeight(i / 20);
      expect(value).toBeGreaterThanOrEqual(last);
      last = value;
    }
  });
});

describe("glassParams", () => {
  it("matches the reference at 280x80 with a 40px radius: 39px rim, 60px slab, IOR 3", () => {
    const params = glassParams({ width: 280, height: 80, radius: 40 });
    expect(params).toMatchObject({ radius: 40, bezel: 39, thickness: 60, ior: 3 });
  });

  it("reproduces the displacement scale of the reference export (173.535) at that size", () => {
    expect(buildPhysicalLens({ width: 280, height: 80, radius: 40 }, undefined, 1).scale).toBeCloseTo(173.535, 2);
  });

  it("makes a smaller box a thinner slab with a narrower rim, and never negative", () => {
    const tab = glassParams({ width: 340, height: 62, radius: 999 });
    expect(tab.radius).toBe(31);
    expect(tab.bezel).toBe(30);
    expect(tab.thickness).toBeCloseTo(46.5, 5);
    const tiny = glassParams({ width: 3, height: 3, radius: 40 });
    expect(tiny.bezel).toBeGreaterThanOrEqual(1);
    expect(tiny.thickness).toBeGreaterThanOrEqual(24);
  });
});

describe("refractionProfile", () => {
  const params = glassParams({ width: 280, height: 80, radius: 40 });
  const profile = refractionProfile(params);

  it("bends light most at the outer rim and almost not at all at the inner edge", () => {
    expect(Math.abs(profile[0])).toBeGreaterThan(Math.abs(profile[profile.length - 1]));
    expect(maxShift(profile)).toBeGreaterThan(20);
  });

  it("scales with the slab: a thicker slab shifts more", () => {
    const thin = maxShift(refractionProfile({ ...params, thickness: 24 }));
    const thick = maxShift(refractionProfile({ ...params, thickness: 80 }));
    expect(thick).toBeGreaterThan(thin);
  });
});

describe("buildDisplacementMap", () => {
  const shape = { width: 120, height: 48, radius: 24 };
  const params = glassParams(shape);
  const profile = refractionProfile(params);
  const scale = maxShift(profile);
  const map = buildDisplacementMap(shape, params, profile, scale);

  it("has the right size and is opaque", () => {
    expect(map.length).toBe(120 * 48 * 4);
    expect(px(map, 120, 60, 24).a).toBe(255);
  });

  it("leaves the middle neutral (128 means no shift)", () => {
    expect(px(map, 120, 60, 24)).toMatchObject({ r: 128, g: 128 });
  });

  it("pushes the left end to the right and the right end to the left, and the top down", () => {
    expect(px(map, 120, 2, 24).r).toBeGreaterThan(128);
    expect(px(map, 120, 117, 24).r).toBeLessThan(128);
    expect(px(map, 120, 60, 1).g).toBeGreaterThan(128);
    expect(px(map, 120, 60, 46).g).toBeLessThan(128);
  });
});

describe("buildSpecularMap", () => {
  const shape = { width: 120, height: 48, radius: 24 };
  const map = buildSpecularMap(shape, glassParams(shape).bezel);

  it("is clear in the middle and lit near the rim", () => {
    expect(px(map, 120, 60, 24).a).toBe(0);
    let lit = 0;
    for (let i = 3; i < map.length; i += 4) if (map[i] > 0) lit += 1;
    expect(lit).toBeGreaterThan(0);
  });
});

describe("buildPhysicalLens", () => {
  it("returns both maps at the box size and the scale of the largest shift", () => {
    const lens = buildPhysicalLens({ width: 100, height: 44, radius: 22 });
    expect(lens.displacement.length).toBe(100 * 44 * 4);
    expect(lens.specular.length).toBe(100 * 44 * 4);
    expect(lens.scale).toBeGreaterThan(0);
  });

  it("stamps an inner lens (the selected tab) into the middle without moving the outer rim", () => {
    const outer = { width: 200, height: 62, radius: 31 };
    const plain = buildPhysicalLens(outer);
    const withInner = buildPhysicalLens(outer, { x: 70, y: 4, width: 60, height: 54, radius: 27 });
    expect(px(plain.displacement, 200, 72, 31)).toMatchObject({ r: 128 });
    expect(px(withInner.displacement, 200, 72, 31).r).not.toBe(128);
    expect(px(withInner.displacement, 200, 2, 31)).toEqual(px(plain.displacement, 200, 2, 31));
    expect(withInner.scale).toBe(plain.scale);
  });

  it("applies the scale ratio to the filter scale only", () => {
    const full = buildPhysicalLens({ width: 100, height: 44, radius: 22 }, undefined, 1);
    const half = buildPhysicalLens({ width: 100, height: 44, radius: 22 }, undefined, 0.5);
    expect(half.scale).toBeCloseTo(full.scale / 2, 6);
    expect(half.displacement).toEqual(full.displacement);
  });
});
