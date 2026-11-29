import { describe, expect, it } from "vitest";
import { LIMITS, isNear, planListMotion, sameIds, type Box } from "./listMotion";

const box = (top: number, left = 0): Box => ({ top, left, width: 300, height: 40 });
const rows = (...tops: [string, number][]) => new Map(tops.map(([id, top]) => [id, box(top)]));

describe("sameIds", () => {
  it("compares order and content", () => {
    expect(sameIds(["a", "b"], ["a", "b"])).toBe(true);
    expect(sameIds(["a", "b"], ["b", "a"])).toBe(false);
    expect(sameIds(["a"], ["a", "b"])).toBe(false);
  });
});

describe("isNear", () => {
  it("includes rows within the margin of the viewport and drops the rest", () => {
    expect(isNear(box(100), 800)).toBe(true);
    expect(isNear(box(1000), 800)).toBe(true);
    expect(isNear(box(5000), 800)).toBe(false);
    expect(isNear(box(-1000), 800)).toBe(false);
  });
});

describe("planListMotion", () => {
  it("glides the rows that stay, with the distance they travelled", () => {
    const plan = planListMotion(rows(["a", 0], ["b", 40], ["c", 80]), rows(["c", 0], ["a", 40], ["b", 80]), 800);
    expect(plan.move).toEqual([
      { id: "c", dx: 0, dy: 80 },
      { id: "a", dx: 0, dy: -40 },
      { id: "b", dx: 0, dy: -40 },
    ]);
    expect(plan.enter).toEqual([]);
    expect(plan.exit).toEqual([]);
  });

  it("fades a removed row out and glides the ones below it up", () => {
    const plan = planListMotion(rows(["a", 0], ["b", 40], ["c", 80]), rows(["a", 0], ["c", 40]), 800);
    expect(plan.exit).toEqual(["b"]);
    expect(plan.move).toEqual([{ id: "c", dx: 0, dy: 40 }]);
  });

  it("brings a new row in", () => {
    const plan = planListMotion(rows(["a", 0]), rows(["n", 0], ["a", 40]), 800);
    expect(plan.enter).toEqual(["n"]);
    expect(plan.move).toEqual([{ id: "a", dx: 0, dy: -40 }]);
  });

  it("ignores sub-pixel differences and rows that did not move", () => {
    const plan = planListMotion(rows(["a", 0.4]), rows(["a", 0]), 800);
    expect(plan.move).toEqual([]);
  });

  it("is bounded so a 688-row list never starts hundreds of animations", () => {
    const before = new Map<string, Box>();
    const after = new Map<string, Box>();
    for (let i = 0; i < 688; i += 1) before.set(`o${i}`, box(i * 2));
    for (let i = 0; i < 688; i += 1) after.set(`n${i}`, box(i * 2));
    const plan = planListMotion(before, after, 800);
    expect(plan.enter.length).toBeLessThanOrEqual(LIMITS.enter);
    expect(plan.exit.length).toBeLessThanOrEqual(LIMITS.exit);
    const shifted = new Map<string, Box>();
    for (let i = 0; i < 688; i += 1) shifted.set(`o${i}`, box(i * 2 + 30));
    expect(planListMotion(before, shifted, 800).move.length).toBeLessThanOrEqual(LIMITS.move);
  });

  it("skips rows far outside the viewport", () => {
    const plan = planListMotion(rows(["a", 9000]), rows(["a", 9040], ["n", 9080]), 800);
    expect(plan).toEqual({ enter: [], exit: [], move: [] });
  });
});
