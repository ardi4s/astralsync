import { describe, expect, it } from "vitest";
import { insetGroup, insetMain, insetRow, insetTitle } from "./InsetList.styles";

const classes = (value: string) => value.split(/\s+/);

describe("inset list styles", () => {
  it("is a flat bordered card on the web and has no card on the PWA", () => {
    const group = classes(insetGroup());
    expect(group).toEqual(expect.arrayContaining(["web:bg-surface", "web:border", "web:rounded-md"]));
    expect(group.filter((name) => /glass|^border|^bg-surface|^rounded/.test(name))).toEqual([]);
  });

  it("has no separator rule on the phone, only on the web", () => {
    const row = classes(insetRow());
    expect(row).toContain("web:not-last:after:h-px");
    expect(row.some((name) => name.startsWith("pwa:") && name.includes("after:"))).toBe(false);
  });

  it("insets the row separator past a leading box and hides it on the last row", () => {
    const row = classes(insetRow());
    expect(row).toContain("data-[leading=true]:[--inset-sep:calc(var(--space-4)_+_32px_+_var(--space-3))]");
    expect(row).toContain("web:not-last:after:h-px");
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
