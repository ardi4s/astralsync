import { describe, expect, it } from "vitest";
import { alert, bookmarklet, codeBlock, sectionBlock, sectionTitle } from "./SettingsSection.styles";

const classes = (value: string) => value.split(/\s+/);

describe("settings section styles", () => {
  it("keeps the stitched seam: a dashed strong border on the bookmarklet", () => {
    expect(classes(bookmarklet())).toEqual(expect.arrayContaining(["border-dashed", "border-border-strong"]));
  });

  it("becomes a soft filled block on the phone for the alert and the code block, without glass or border", () => {
    for (const value of [alert(), codeBlock()]) {
      expect(classes(value)).toEqual(expect.arrayContaining(["pwa:bg-field", "pwa:border-0"]));
      expect(classes(value).some((name) => name.includes("glass"))).toBe(false);
    }
  });

  it("hides the title of a sub page and drops the last section's hairline", () => {
    expect(classes(sectionTitle({ hidden: true }))).toContain("hidden");
    expect(classes(sectionBlock())).toContain("web:last:[border-bottom:0]");
  });
});
