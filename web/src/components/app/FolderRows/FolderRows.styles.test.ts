import { describe, expect, it } from "vitest";
import { count, note } from "./FolderRows.styles";

describe("row secondary lines", () => {
  it("sets words in Geist Sans and keeps counts in Geist Mono", () => {
    expect(note().split(/\s+/)).toEqual(expect.arrayContaining(["font-sans", "text-phone-meta", "text-text-secondary"]));
    expect(note()).not.toContain("font-mono");
    expect(count()).toContain("font-mono");
  });
});

describe("More's destinations", () => {
  it("names them at the size and weight of the section headings on the same screen", async () => {
    const { destination } = await import("../IconRows/IconRows.styles");
    const { heading } = await import("../../../pages/MorePage.styles");
    for (const role of ["text-phone-section", "font-bold"]) {
      expect(destination()).toContain(role);
      expect(heading()).toContain(role);
    }
  });
});
