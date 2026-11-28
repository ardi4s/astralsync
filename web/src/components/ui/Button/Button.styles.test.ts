import { describe, expect, it } from "vitest";
import { button } from "./Button.styles";

const classes = (value: string) => value.split(/\s+/);

describe("button styles", () => {
  it("defaults to a secondary, medium button", () => {
    expect(button()).toBe(button({ variant: "secondary", size: "md" }));
  });

  it("keeps the two styles apart", () => {
    const primary = classes(button({ variant: "primary" }));
    expect(primary).toContain("web:rounded-sm");
    expect(primary).toContain("pwa:rounded-full");
    expect(primary).toContain("web:not-disabled:hover:bg-primary-hover");
    expect(primary.some((c) => c.startsWith("hover:"))).toBe(false);
  });

  it("uses glass only on the PWA for secondary buttons", () => {
    const secondary = classes(button({ variant: "secondary" }));
    expect(secondary).toContain("pwa:glass-thin");
    expect(secondary).toContain("web:bg-surface");
    expect(secondary).not.toContain("glass-thin");
  });

  it("sizes per style", () => {
    expect(classes(button({ size: "sm" }))).toEqual(expect.arrayContaining(["h-(--control-height-sm)", "pwa:min-h-9"]));
    expect(classes(button({ size: "lg" }))).toEqual(expect.arrayContaining(["h-(--control-height-lg)", "pwa:min-h-[50px]"]));
  });

  it("reacts to its container", () => {
    const base = classes(button());
    expect(base).toContain("web:in-data-large-controls:h-(--control-height-lg)");
    expect(base).toContain("max-[640px]:in-data-dialog-footer:w-full");
    expect(base).toContain("pwa:in-data-stretch-buttons:w-full");
  });

  it("keeps a phone label inside its capsule: side padding, and wrapping instead of overflow", () => {
    for (const size of ["sm", "md", "lg"] as const) {
      const list = classes(button({ size }));
      expect(list.some((c) => /^pwa:px-[1-9]/.test(c)), `${size} has side padding`).toBe(true);
      expect(list).not.toContain("pwa:px-0");
      expect(list).toEqual(expect.arrayContaining(["pwa:h-auto", "pwa:max-w-full", "pwa:whitespace-normal", "pwa:text-center"]));
    }
  });

  it("never animates on the PWA through CSS transitions", () => {
    expect(classes(button()).filter((c) => c.startsWith("transition") || c.startsWith("pwa:transition"))).toEqual([]);
  });
});
