import { describe, expect, it } from "vitest";
import { flipDeltas } from "./useFlip";

describe("flipDeltas", () => {
  it("reports the inverse offset for items that moved", () => {
    const before = new Map([["a", { x: 0, y: 0 }], ["b", { x: 60, y: 0 }]]);
    const after = new Map([["b", { x: 0, y: 0 }], ["c", { x: 60, y: 0 }]]);
    expect([...flipDeltas(before, after)]).toEqual([["b", { x: 60, y: 0 }]]);
  });

  it("ignores items that did not move or are new", () => {
    const same = new Map([["a", { x: 10, y: 4 }]]);
    expect(flipDeltas(same, new Map([["a", { x: 10.2, y: 4 }]])).size).toBe(0);
    expect(flipDeltas(new Map(), same).size).toBe(0);
  });

  it("catches a wrap to the next line", () => {
    const delta = flipDeltas(new Map([["a", { x: 300, y: 0 }]]), new Map([["a", { x: 0, y: 28 }]]));
    expect(delta.get("a")).toEqual({ x: 300, y: -28 });
  });
});
