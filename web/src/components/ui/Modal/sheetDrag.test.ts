import { describe, expect, it } from "vitest";
import { flickVelocity, sheetOffset, shouldDismissSheet } from "./sheetDrag";

describe("sheet drag", () => {
  it("follows the finger down and ignores upward movement", () => {
    expect(sheetOffset(80)).toBe(80);
    expect(sheetOffset(-40)).toBe(0);
  });

  it("dismisses past 30% of the height", () => {
    expect(shouldDismissSheet(150, 500, 0)).toBe(true);
    expect(shouldDismissSheet(149, 500, 0)).toBe(false);
  });

  it("dismisses on a fast flick even when short, but not on a twitch", () => {
    expect(shouldDismissSheet(40, 500, 0.8)).toBe(true);
    expect(shouldDismissSheet(10, 500, 2)).toBe(false);
  });

  it("springs back for a slow, short drag", () => {
    expect(shouldDismissSheet(60, 500, 0.1)).toBe(false);
    expect(shouldDismissSheet(0, 500, 3)).toBe(false);
  });

  it("measures velocity over the last 100ms only", () => {
    expect(flickVelocity([{ t: 0, y: 0 }])).toBe(0);
    expect(
      flickVelocity([
        { t: 0, y: 0 },
        { t: 500, y: 10 },
        { t: 550, y: 30 },
        { t: 600, y: 80 },
      ]),
    ).toBeCloseTo(70 / 100, 5);
    expect(
      flickVelocity([
        { t: 0, y: 0 },
        { t: 0, y: 50 },
      ]),
    ).toBe(0);
  });
});
