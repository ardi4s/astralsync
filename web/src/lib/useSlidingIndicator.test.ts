import { describe, expect, it } from "vitest";
import { indicatorStyle, measureIndicator, sameRect } from "./useSlidingIndicator";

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
  });
});

describe("sameRect and indicatorStyle", () => {
  it("compares boxes by value", () => {
    expect(sameRect({ x: 1, y: 2, w: 3, h: 4 }, { x: 1, y: 2, w: 3, h: 4 })).toBe(true);
    expect(sameRect({ x: 1, y: 2, w: 3, h: 4 }, { x: 1, y: 2, w: 9, h: 4 })).toBe(false);
    expect(sameRect(null, null)).toBe(true);
    expect(sameRect(null, { x: 0, y: 0, w: 1, h: 1 })).toBe(false);
  });

  it("positions with transform and hides when unmeasured", () => {
    expect(indicatorStyle({ x: 10, y: 0, w: 50, h: 28 })).toEqual({
      width: 50,
      height: 28,
      transform: "translate3d(10px, 0px, 0)",
      opacity: 1,
    });
    expect(indicatorStyle(null)).toEqual({ opacity: 0 });
  });
});
