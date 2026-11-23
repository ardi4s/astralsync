import { describe, expect, it } from "vitest";
import {
  DURATIONS,
  SPRINGS,
  appearDelay,
  sheetDismissDuration,
  spring,
  springLinear,
  springOrInstant,
  springPosition,
  springSettleTime,
  translateYFromMatrix,
  tween,
} from "./motion";

describe("springPosition", () => {
  it("starts at 0 and settles on 1", () => {
    for (const spec of Object.values(SPRINGS)) {
      expect(springPosition(spec, 0)).toBe(0);
      expect(springPosition(spec, 5)).toBeCloseTo(1, 4);
    }
  });

  it("only overshoots for the bouncy preset", () => {
    const max = (spec: (typeof SPRINGS)[keyof typeof SPRINGS]) =>
      Math.max(...Array.from({ length: 200 }, (_, i) => springPosition(spec, i / 100)));
    expect(max(SPRINGS.smooth)).toBeLessThanOrEqual(1.0001);
    expect(max(SPRINGS.bouncy)).toBeGreaterThan(1.05);
  });

  it("handles critically damped and overdamped springs", () => {
    expect(springPosition({ stiffness: 100, damping: 20, mass: 1 }, 5)).toBeCloseTo(1, 4);
    expect(springPosition({ stiffness: 100, damping: 40, mass: 1 }, 5)).toBeCloseTo(1, 3);
  });
});

describe("springLinear", () => {
  it("emits a linear() easing from 0 to 1", () => {
    const css = springLinear(SPRINGS.snappy);
    expect(css).toMatch(/^linear\(0, .+, 1\)$/);
    expect(css.split(",").length).toBe(32);
  });

  it("settles in under a second for every preset", () => {
    for (const spec of Object.values(SPRINGS)) expect(springSettleTime(spec)).toBeLessThan(1);
  });

  it("matches the curves in motion.css", async () => {
    // Variable specifier: the app tsconfig has no Node types.
    const fsModule = "node:fs";
    const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const css = readFileSync(new URL("../styles/ios/motion.css", import.meta.url), "utf8");
    for (const [name, spec] of Object.entries(SPRINGS)) {
      expect(css).toContain(`--as-spring-${name}: ${springLinear(spec)};`);
    }
  });
});

describe("motion library presets", () => {
  it("builds spring transitions from the presets", () => {
    expect(spring("snappy")).toEqual({ type: "spring", stiffness: 380, damping: 30, mass: 1 });
  });

  it("is instant under reduced motion", () => {
    expect(springOrInstant("snappy", true)).toEqual({ duration: 0 });
    expect(springOrInstant("snappy", false)).toEqual(spring("snappy"));
    expect(tween("state", true).duration).toBe(0);
    expect(tween("state").duration).toBe(0.15);
  });

  it("matches the duration tokens in motion.css", async () => {
    const fsModule = "node:fs";
    const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const css = readFileSync(
      new URL("../../../packages/design-tokens/src/motion.css", import.meta.url),
      "utf8",
    );
    for (const [name, seconds] of Object.entries(DURATIONS)) {
      expect(css).toContain(`--duration-${name}: ${Math.round(seconds * 1000)}ms;`);
    }
  });
});

describe("sheetDismissDuration", () => {
  it("follows the finger's speed within bounds", () => {
    expect(sheetDismissDuration(300, 3)).toBe(120);
    expect(sheetDismissDuration(300, 1.5)).toBe(200);
    expect(sheetDismissDuration(300, 0.5)).toBe(240);
  });

  it("falls back to the slowest duration without velocity", () => {
    expect(sheetDismissDuration(300, 0)).toBe(240);
    expect(sheetDismissDuration(0, 1)).toBe(120);
  });
});

describe("translateYFromMatrix", () => {
  it("reads 2d and 3d matrices", () => {
    expect(translateYFromMatrix("matrix(1, 0, 0, 1, 0, 42)")).toBe(42);
    expect(translateYFromMatrix("matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,17.5,0,1)")).toBe(17.5);
  });

  it("treats none and junk as zero", () => {
    expect(translateYFromMatrix("none")).toBe(0);
    expect(translateYFromMatrix(undefined)).toBe(0);
    expect(translateYFromMatrix("translateY(4px)")).toBe(0);
  });
});

describe("appearDelay", () => {
  it("staggers the first rows and caps the delay", () => {
    expect(appearDelay(0)).toBe(0);
    expect(appearDelay(3)).toBe(72);
    expect(appearDelay(40)).toBe(192);
  });
});
