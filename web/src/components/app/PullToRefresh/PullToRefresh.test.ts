import { describe, expect, it } from "vitest";
import { pullOpacity } from "./PullToRefresh";

describe("pullOpacity", () => {
  it("fades the indicator in over the first 40 px and clamps", () => {
    expect(pullOpacity(0)).toBe(0);
    expect(pullOpacity(20)).toBe(0.5);
    expect(pullOpacity(120)).toBe(1);
    expect(pullOpacity(-5)).toBe(0);
  });
});
