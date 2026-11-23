import { describe, expect, it } from "vitest";
import { filterChip, filterChips } from "./FilterBar.styles";

const classes = (value: string) => value.split(/\s+/);

describe("filter bar styles", () => {
  it("fills the selected chip on the PWA and leaves it to the sliding pill on the web", () => {
    const chip = classes(filterChip());
    expect(chip).toEqual(expect.arrayContaining(["aria-pressed:bg-primary", "web:aria-pressed:bg-transparent"]));
  });

  it("fades the scroll edges through data attributes", () => {
    const chips = classes(filterChips());
    expect(chips.some((c) => c.startsWith("data-[fade-end=true]:"))).toBe(true);
    expect(chips.some((c) => c.startsWith("data-[fade-start=true]:"))).toBe(true);
  });
});
