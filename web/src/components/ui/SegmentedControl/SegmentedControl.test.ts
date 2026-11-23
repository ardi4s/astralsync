import { describe, expect, it } from "vitest";
import { nextSegmentIndex } from "./SegmentedControl";

describe("nextSegmentIndex", () => {
  it("moves with the arrows and wraps", () => {
    expect(nextSegmentIndex("ArrowRight", 0, 3)).toBe(1);
    expect(nextSegmentIndex("ArrowRight", 2, 3)).toBe(0);
    expect(nextSegmentIndex("ArrowLeft", 0, 3)).toBe(2);
    expect(nextSegmentIndex("ArrowUp", 1, 3)).toBe(0);
    expect(nextSegmentIndex("ArrowDown", 1, 3)).toBe(2);
  });

  it("jumps to the ends and ignores other keys", () => {
    expect(nextSegmentIndex("Home", 2, 3)).toBe(0);
    expect(nextSegmentIndex("End", 0, 3)).toBe(2);
    expect(nextSegmentIndex("a", 0, 3)).toBeNull();
    expect(nextSegmentIndex("ArrowRight", 0, 0)).toBeNull();
  });
});
