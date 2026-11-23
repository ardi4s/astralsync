import { describe, expect, it } from "vitest";
import { rollCells, rollDelay, rollOffset } from "./RollingNumber";

describe("rollCells", () => {
  it("keys digits from the right so columns stay put as numbers grow", () => {
    expect(rollCells("9").map((c) => c.key)).toEqual(["c0"]);
    expect(rollCells("10").map((c) => [c.key, c.digit])).toEqual([
      ["c1", 1],
      ["c0", 0],
    ]);
  });

  it("keeps separators as plain characters", () => {
    expect(rollCells("1,204").map((c) => (c.digit === null ? c.char : c.digit))).toEqual([1, ",", 2, 0, 4]);
  });
});

describe("roll timing", () => {
  it("starts higher digits a touch later, like the CSS did", () => {
    expect([0, 1, 2, 5].map(rollDelay)).toEqual([0, 0.03, 0.06, 0.06]);
  });

  it("moves a strip by tenths of its height", () => {
    expect(rollOffset(0)).toBe("0%");
    expect(rollOffset(7)).toBe("-70%");
  });
});
