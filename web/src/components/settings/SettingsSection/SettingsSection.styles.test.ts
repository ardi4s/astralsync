import { describe, expect, it } from "vitest";
import { alert, bookmarklet, codeBlock, sectionBlock, sectionTitle } from "./SettingsSection.styles";

const classes = (value: string) => value.split(/\s+/);

describe("settings section styles", () => {
  it("keeps the stitched seam: a dashed strong border on the bookmarklet", () => {
    expect(classes(bookmarklet())).toEqual(expect.arrayContaining(["border-dashed", "border-border-strong"]));
  });

  it("becomes glass on the phone for the alert and the code block", () => {
    for (const value of [alert(), codeBlock()]) {
      expect(classes(value)).toEqual(expect.arrayContaining(["pwa:glass-card", "pwa:border-glass-edge", "pwa:shadow-glass-card"]));
    }
  });

  it("hides the title of a sub page and drops the last section's hairline", () => {
    expect(classes(sectionTitle({ hidden: true }))).toContain("hidden");
    expect(classes(sectionBlock())).toContain("last:[border-bottom:0]");
  });
});
