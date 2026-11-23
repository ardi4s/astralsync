import { describe, expect, it } from "vitest";
import { flickVelocity, rubberBand, sheetOffset, sheetRelease, shouldDismissSheet } from "./sheetDrag";

describe("sheet drag", () => {
  it("follows the finger down 1:1", () => {
    expect(sheetOffset(80, 500)).toBe(80);
  });

  it("rubber-bands upward: gives a little, more resistance the further it goes", () => {
    const small = -sheetOffset(-40, 500);
    const large = -sheetOffset(-400, 500);
    expect(small).toBeGreaterThan(0);
    expect(small).toBeLessThan(40);
    expect(large / 400).toBeLessThan(small / 40);
    expect(rubberBand(1e6, 500)).toBeLessThan(500);
    expect(sheetOffset(-40)).toBe(0);
  });

  it("never dismisses from an upward pull", () => {
    expect(shouldDismissSheet(sheetOffset(-300, 500), 500, 2)).toBe(false);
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

  it("releases past the distance threshold or on a flick, else springs back", () => {
    expect(sheetRelease(160, 500, 0)).toEqual({ action: "dismiss", remaining: 340 });
    expect(sheetRelease(40, 500, 0.9)).toEqual({ action: "dismiss", remaining: 460 });
    expect(sheetRelease(40, 500, 0.1)).toEqual({ action: "back" });
    expect(sheetRelease(400, 500, 3, true)).toEqual({ action: "back" });
  });
});
