import { describe, expect, it } from "vitest";
import { PLAYED } from "./motion";
import { indicatorTarget, indicatorTransition, measureIndicator, sameRect } from "./useSlidingIndicator";

const box = (offsetLeft: number, offsetTop: number, offsetWidth: number, offsetHeight: number) => ({
  offsetLeft,
  offsetTop,
  offsetWidth,
  offsetHeight,
});

describe("measureIndicator", () => {
  it("reads the active item's box", () => {
    expect(measureIndicator(box(12, 4, 80, 28))).toEqual({ x: 12, y: 4, w: 80, h: 28 });
  });

  it("is null without an active or visible item", () => {
    expect(measureIndicator(null)).toBeNull();
    expect(measureIndicator(box(0, 0, 0, 28))).toBeNull();
    expect(measureIndicator(box(0, 0, 0, 0), true)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
});

describe("sameRect and indicatorStyle", () => {
  it("compares boxes by value", () => {
    expect(sameRect({ x: 1, y: 2, w: 3, h: 4 }, { x: 1, y: 2, w: 3, h: 4 })).toBe(true);
    expect(sameRect({ x: 1, y: 2, w: 3, h: 4 }, { x: 1, y: 2, w: 9, h: 4 })).toBe(false);
    expect(sameRect(null, null)).toBe(true);
    expect(sameRect(null, { x: 0, y: 0, w: 1, h: 1 })).toBe(false);
  });

  it("targets position and size, and hides when unmeasured", () => {
    expect(indicatorTarget({ x: 10, y: 0, w: 50, h: 28 })).toEqual({ x: 10, y: 0, width: 50, height: 28, opacity: 1 });
    expect(indicatorTarget(null)).toEqual({ opacity: 0 });
    expect(indicatorTarget(null, true)).toEqual({});
  });
});

describe("indicatorTransition", () => {
  it("slides on the snappy spring as the CSS played it", () => {
    expect(indicatorTransition("web", true, false)).toMatchObject({ default: PLAYED.snappy360 });
    expect(indicatorTransition("tabbar", true, false)).toMatchObject({ default: PLAYED.snappy380 });
  });

  it("jumps on first placement and under reduced motion", () => {
    expect(indicatorTransition("web", false, false)).toEqual({ duration: 0 });
    expect(indicatorTransition("web", true, true)).toEqual({ duration: 0 });
    expect(indicatorTransition("tabbar", true, true)).toEqual({ duration: 0 });
  });
});
