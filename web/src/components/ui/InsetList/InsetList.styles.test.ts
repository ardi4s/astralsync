import { describe, expect, it } from "vitest";
import { insetGroup, insetLegacy } from "./InsetList.styles";

const classes = (value: string) => value.split(/\s+/);

describe("inset list styles", () => {
  it("is a flat card on the web and a glass card on the PWA", () => {
    const group = classes(insetGroup());
    expect(group).toEqual(expect.arrayContaining(["bg-surface", "pwa:glass-card", "pwa:border-glass-edge", "pwa:shadow-glass-card"]));
    expect(group).not.toContain("glass-card");
  });

  it("keeps the row parts on their legacy hooks until the pages move", () => {
    expect(insetLegacy.row).toBe("as-inset__row");
    expect(insetLegacy.main).toBe("as-inset__main");
  });
});
