import { describe, expect, it } from "vitest";
import { count, note } from "./FolderRows.styles";

describe("row secondary lines", () => {
  it("sets words in Geist Sans and keeps counts in Geist Mono", () => {
    expect(note().split(/\s+/)).toEqual(expect.arrayContaining(["font-sans", "text-phone-meta", "text-text-secondary"]));
    expect(note()).not.toContain("font-mono");
    expect(count()).toContain("font-mono");
  });
});
