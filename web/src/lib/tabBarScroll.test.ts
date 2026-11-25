import { describe, expect, it } from "vitest";
import { initialTabBarScroll, isScrolled, nextTabBarScroll, type TabBarScroll } from "./tabBarScroll";

const run = (positions: number[], from: TabBarScroll = initialTabBarScroll) =>
  positions.reduce((state, y) => nextTabBarScroll(state, y), from);

describe("tab bar scroll", () => {
  it("stays open near the top however far you drag", () => {
    expect(run([10, 30, 50, 60]).minimized).toBe(false);
  });

  it("minimises after scrolling down past the threshold", () => {
    expect(run([20, 80, 140]).minimized).toBe(true);
  });

  it("ignores a small wobble in either direction", () => {
    const minimized = run([20, 80, 140]);
    expect(run([136, 141, 138], minimized).minimized).toBe(true);
    const open = run([20, 30]);
    expect(run([32, 28, 34], open).minimized).toBe(false);
  });

  it("opens again after scrolling up, and at the top", () => {
    const minimized = run([20, 80, 140, 300]);
    expect(run([280], minimized).minimized).toBe(false);
    expect(run([299, 200, 10], minimized).minimized).toBe(false);
  });

  it("follows the turn: minimised bar tracks the highest point, open bar the lowest", () => {
    const minimized = run([20, 80, 140, 300, 290, 310]);
    expect(minimized).toEqual({ minimized: true, anchor: 310 });
    expect(run([300, 120, 130], run([20, 80, 140, 300])).minimized).toBe(false);
  });

  it("ignores a non-finite position and reports scrolled content", () => {
    expect(nextTabBarScroll(initialTabBarScroll, Number.NaN)).toBe(initialTabBarScroll);
    expect(isScrolled(0)).toBe(false);
    expect(isScrolled(9)).toBe(true);
  });
});
