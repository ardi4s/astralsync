import { describe, expect, it } from "vitest";
import { morphName, nearViewport } from "./layoutMorph";

describe("morphName", () => {
  it("turns an opaque id into a CSS identifier", () => {
    expect(morphName("bm", "01a2031e-7f87-7599-85ed-0247119820df")).toBe("bm-01a2031e-7f87-7599-85ed-0247119820df");
    expect(morphName("bmt", "a b/c:d")).toBe("bmt-abcd");
    expect(morphName("bm", "")).toBe("bm-x");
    expect(morphName("bm", "1")).toMatch(/^[a-z]/);
  });
});

describe("nearViewport", () => {
  const rect = (top: number, bottom: number, left = 0, right = 100) => ({ top, bottom, left, right });
  it("keeps items on screen or within the margin", () => {
    expect(nearViewport(rect(10, 50), 1000, 800)).toBe(true);
    expect(nearViewport(rect(900, 950), 1000, 800)).toBe(true);
    expect(nearViewport(rect(-150, -120), 1000, 800)).toBe(true);
  });
  it("drops items far outside", () => {
    expect(nearViewport(rect(1200, 1300), 1000, 800)).toBe(false);
    expect(nearViewport(rect(-500, -300), 1000, 800)).toBe(false);
  });
});
