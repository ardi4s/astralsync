import { describe, expect, it } from "vitest";
import { coverNeedsFit } from "./coverFit";

describe("coverNeedsFit", () => {
  it("fills when the shapes are close", () => {
    expect(coverNeedsFit(1600, 1000, 300, 187)).toBe(false);
  });
  it("fits a wide social card in a 16:10 tile", () => {
    expect(coverNeedsFit(1200, 630, 300, 187)).toBe(true);
  });
  it("fills a wide card in a strip of a similar shape", () => {
    expect(coverNeedsFit(1200, 630, 320, 160)).toBe(false);
    expect(coverNeedsFit(1200, 630, 300, 187)).toBe(true);
  });
  it("ignores a box that is not laid out", () => {
    expect(coverNeedsFit(1200, 630, 0, 0)).toBe(false);
  });
});
