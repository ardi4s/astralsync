import { describe, expect, it } from "vitest";
import {
  DURATIONS,
  SPRINGS,
  APPEAR_STAGGER_ROWS,
  EASE_NAV,
  EASE_STANDARD,
  PLAYED,
  appearDelay,
  fade,
  playedSpring,
  springEase,
  sheetDismissDuration,
  spring,
  springLinear,
  springOrInstant,
  springPosition,
  springSettleTime,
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

  it("matches the snappy curve the CSS transitions still use (theme/animation.css)", async () => {
    // Variable specifier: the app tsconfig has no Node types.
    const fsModule = "node:fs";
    const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const css = readFileSync(new URL("../styles/theme/animation.css", import.meta.url), "utf8");
    expect(css).toContain(`--ease-spring-snappy: ${springLinear(SPRINGS.snappy)};`);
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

describe("motion scale", () => {
  it("matches --motion-* in motion.css", async () => {
    const fsModule = "node:fs";
    const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const css = readFileSync(new URL("../../../packages/design-tokens/src/motion.css", import.meta.url), "utf8");
    const { MOTION } = await import("./motion");
    for (const [name, seconds] of Object.entries(MOTION)) {
      expect(css).toContain(`--motion-${name}: ${Math.round(seconds * 1000)}ms;`);
    }
  });

  it("staggers the web 30 ms apart and stops at 10 rows", async () => {
    const { webAppearDelay } = await import("./motion");
    expect(webAppearDelay(0)).toBe(0);
    expect(webAppearDelay(1)).toBe(30);
    expect(webAppearDelay(10)).toBe(300);
    expect(webAppearDelay(400)).toBe(300);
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

describe("appearDelay", () => {
  it("staggers the first rows and caps the delay", () => {
    expect(appearDelay(0)).toBe(0);
    expect(appearDelay(3)).toBe(72);
    expect(appearDelay(40)).toBe(168);
  });
});

describe("playedSpring", () => {
  const zeta = (s: { stiffness: number; damping: number; mass: number }) =>
    s.damping / (2 * Math.sqrt(s.stiffness * s.mass));

  it("keeps the damping ratio, so the overshoot does not change", () => {
    for (const name of ["smooth", "snappy", "bouncy"] as const) {
      expect(zeta(playedSpring(name, 400))).toBeCloseTo(zeta(SPRINGS[name]), 1);
    }
  });

  it("settles in the time it is played over", () => {
    const ms = Math.round(springSettleTime(playedSpring("smooth", 400)) * 1000);
    expect(Math.abs(ms - 400)).toBeLessThan(25);
  });

  it("matches the values the plan lists", () => {
    expect(PLAYED.smooth400).toMatchObject({ damping: 45 });
    expect(Math.abs(PLAYED.smooth400.stiffness - 513)).toBeLessThanOrEqual(1);
    expect(PLAYED.snappy380).toMatchObject({ stiffness: 466 });
    expect(PLAYED.bouncy600.stiffness).toBeGreaterThan(440);
  });
});

describe("springEase", () => {
  it("starts and ends exactly on 0 and 1", () => {
    for (const name of ["smooth", "snappy", "bouncy"] as const) {
      expect(springEase(name)(0)).toBe(0);
      expect(springEase(name)(1)).toBe(1);
    }
  });

  it("never overshoots for smooth and peaks near 1.023 for snappy", () => {
    const peak = (name: "smooth" | "snappy") =>
      Math.max(...Array.from({ length: 200 }, (_, i) => springEase(name)(i / 199)));
    expect(peak("smooth")).toBeLessThanOrEqual(1.0001);
    expect(peak("snappy")).toBeGreaterThan(1.02);
    expect(peak("snappy")).toBeLessThan(1.03);
  });
});

describe("fade and easings", () => {
  it("fades linearly over the state duration unless told otherwise", () => {
    expect(fade()).toEqual({ duration: 0.15, ease: "linear" });
    expect(fade(0.14).duration).toBe(0.14);
  });

  it("keeps the CSS cubic-bezier points", () => {
    expect(EASE_STANDARD).toEqual([0.175, 0.885, 0.32, 1.1]);
    expect(EASE_NAV).toEqual([0.32, 0.72, 0, 1]);
    expect(APPEAR_STAGGER_ROWS).toBe(7);
  });
});

describe("scrollEdgeOpacity", () => {
  it("is 0 at the top, linear over the range, 1 beyond it", async () => {
    const { scrollEdgeOpacity, SCROLL_EDGE_RANGE } = await import("./motion");
    expect(scrollEdgeOpacity(0)).toBe(0);
    expect(scrollEdgeOpacity(SCROLL_EDGE_RANGE[1] / 2)).toBeCloseTo(0.5);
    expect(scrollEdgeOpacity(SCROLL_EDGE_RANGE[1])).toBe(1);
    expect(scrollEdgeOpacity(5000)).toBe(1);
  });

  it("clamps rubber-band (negative) and invalid input to 0", async () => {
    const { scrollEdgeOpacity } = await import("./motion");
    expect(scrollEdgeOpacity(-40)).toBe(0);
    expect(scrollEdgeOpacity(Number.NaN)).toBe(0);
    expect(scrollEdgeOpacity(10, [10, 10])).toBe(0);
  });
});
