import { describe, expect, it } from "vitest";
import { nextChipIndex, overflowEdges } from "./FilterBar";

describe("nextChipIndex", () => {
  it("moves with left and right arrows and wraps", () => {
    expect(nextChipIndex("ArrowRight", 0, 3)).toBe(1);
    expect(nextChipIndex("ArrowRight", 2, 3)).toBe(0);
    expect(nextChipIndex("ArrowLeft", 0, 3)).toBe(2);
  });

  it("jumps to the ends and ignores other keys", () => {
    expect(nextChipIndex("Home", 2, 3)).toBe(0);
    expect(nextChipIndex("End", 0, 3)).toBe(2);
    expect(nextChipIndex("ArrowDown", 0, 3)).toBeNull();
    expect(nextChipIndex("Enter", 0, 3)).toBeNull();
    expect(nextChipIndex("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("overflowEdges", () => {
  it("reports which ends hide chips", () => {
    expect(overflowEdges(0, 300, 300)).toEqual({ start: false, end: false });
    expect(overflowEdges(0, 300, 500)).toEqual({ start: false, end: true });
    expect(overflowEdges(100, 300, 500)).toEqual({ start: true, end: true });
    expect(overflowEdges(200, 300, 500)).toEqual({ start: true, end: false });
  });
});
