import { describe, expect, it } from "vitest";
import { insetGroup, insetMain, insetRow, insetTitle } from "./InsetList.styles";

const classes = (value: string) => value.split(/\s+/);

describe("inset list styles", () => {
  it("is a flat card on the web and a glass card on the PWA", () => {
    const group = classes(insetGroup());
    expect(group).toEqual(expect.arrayContaining(["bg-surface", "pwa:glass-card", "pwa:border-glass-edge", "pwa:shadow-glass-card"]));
    expect(group).not.toContain("glass-card");
  });

  it("insets the row separator past a leading box and hides it on the last row", () => {
    const row = classes(insetRow());
    expect(row).toContain("data-[leading=true]:[--inset-sep:calc(var(--space-4)_+_32px_+_var(--space-3))]");
    expect(row).toContain("not-last:after:h-px");
  });

  it("only a tappable area carries the press feedback", () => {
    expect(classes(insetMain({ interactive: true }))).toContain("cursor-pointer");
    expect(classes(insetMain())).not.toContain("cursor-pointer");
  });

  it("colours a destructive title", () => {
    expect(classes(insetTitle({ destructive: true }))).toContain("text-danger-text");
    expect(classes(insetTitle())).not.toContain("text-danger-text");
  });
});
