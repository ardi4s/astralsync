import { describe, expect, it } from "vitest";
import { rollCells } from "./RollingNumber";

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
