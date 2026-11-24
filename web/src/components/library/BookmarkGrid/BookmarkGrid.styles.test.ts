import { describe, expect, it } from "vitest";
import { grid } from "./BookmarkGrid.styles";

describe("grid styles", () => {
  it("sizes tracks from the requested column count, with a floor per width", () => {
    const value = grid();
    expect(value).toContain("var(--as-grid-cols)");
    expect(value).toContain("[--as-tile-min:64px]");
    expect(value).toContain("max-[640px]:[--as-tile-min:120px]");
  });
});
