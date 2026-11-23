import { describe, expect, it } from "vitest";
import {
  EDGE_GUARD,
  GESTURE_SLOP,
  PULL_MAX,
  PULL_THRESHOLD,
  SWIPE_COMMIT,
  SWIPE_MAX,
  classifyAxis,
  pullDistance,
  shouldRefresh,
  startsAtScreenEdge,
  swipeAction,
  swipeOffset, swipeVelocity } from "./gestures";

describe("classifyAxis", () => {
  it("waits until the finger has moved past the slop", () => {
    expect(classifyAxis(0, 0)).toBe("pending");
    expect(classifyAxis(GESTURE_SLOP - 1, 0)).toBe("pending");
    expect(classifyAxis(-(GESTURE_SLOP - 1), GESTURE_SLOP - 1)).toBe("pending");
  });

  it("calls a clearly sideways move horizontal, in both directions", () => {
    expect(classifyAxis(40, 5)).toBe("horizontal");
    expect(classifyAxis(-40, -5)).toBe("horizontal");
  });

  it("calls vertical and diagonal moves a scroll so rows do not twitch", () => {
    expect(classifyAxis(2, 40)).toBe("vertical");
    expect(classifyAxis(30, 30)).toBe("vertical");
    expect(classifyAxis(40, 30)).toBe("vertical");
  });
});

describe("pull to refresh", () => {
  it("ignores upward and zero movement", () => {
    expect(pullDistance(0)).toBe(0);
    expect(pullDistance(-50)).toBe(0);
    expect(pullDistance(Number.NaN)).toBe(0);
  });

  it("resists: the indicator moves less than the finger", () => {
    expect(pullDistance(100)).toBeLessThan(100);
    expect(pullDistance(100)).toBeGreaterThan(pullDistance(50));
  });

  it("stops at the maximum however far the finger goes", () => {
    expect(pullDistance(10_000)).toBe(PULL_MAX);
  });

  it("refreshes only once the threshold is reached", () => {
    expect(shouldRefresh(PULL_THRESHOLD - 1)).toBe(false);
    expect(shouldRefresh(PULL_THRESHOLD)).toBe(true);
    expect(shouldRefresh(pullDistance(40))).toBe(false);
    expect(shouldRefresh(pullDistance(300))).toBe(true);
  });
});

describe("row swipe", () => {
  it("follows the finger exactly up to the commit point", () => {
    expect(swipeOffset(50)).toBe(50);
    expect(swipeOffset(-50)).toBe(-50);
    expect(swipeOffset(SWIPE_COMMIT)).toBe(SWIPE_COMMIT);
  });

  it("stiffens past the commit point and never exceeds the maximum", () => {
    expect(swipeOffset(SWIPE_COMMIT + 40)).toBeLessThan(SWIPE_COMMIT + 40);
    expect(swipeOffset(SWIPE_COMMIT + 40)).toBeGreaterThan(SWIPE_COMMIT);
    expect(swipeOffset(5000)).toBe(SWIPE_MAX);
    expect(swipeOffset(-5000)).toBe(-SWIPE_MAX);
  });

  it("maps right to edit and left to delete only past the commit distance", () => {
    expect(swipeAction(SWIPE_COMMIT)).toBe("edit");
    expect(swipeAction(-SWIPE_COMMIT)).toBe("delete");
    expect(swipeAction(SWIPE_COMMIT - 1)).toBeNull();
    expect(swipeAction(-(SWIPE_COMMIT - 1))).toBeNull();
    expect(swipeAction(0)).toBeNull();
  });

  it("leaves the screen edges to the system back gesture", () => {
    expect(startsAtScreenEdge(0, 390)).toBe(true);
    expect(startsAtScreenEdge(EDGE_GUARD - 1, 390)).toBe(true);
    expect(startsAtScreenEdge(390 - EDGE_GUARD + 1, 390)).toBe(true);
    expect(startsAtScreenEdge(EDGE_GUARD, 390)).toBe(false);
    expect(startsAtScreenEdge(195, 390)).toBe(false);
  });
});

describe("swipeVelocity", () => {
  it("measures px/ms over the last 100 ms", () => {
    expect(swipeVelocity([{ t: 0, x: 0 }])).toBe(0);
    expect(
      swipeVelocity([
        { t: 0, x: 0 },
        { t: 500, x: 10 },
        { t: 600, x: -90 },
      ]),
    ).toBeCloseTo(-1, 5);
  });
});
