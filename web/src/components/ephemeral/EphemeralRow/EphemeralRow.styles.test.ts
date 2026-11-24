import { describe, expect, it } from "vitest";
import { avatar, ephemeralRow, rowBox } from "./EphemeralRow.styles";

const classes = (value: string) => value.split(/\s+/);

describe("ephemeral row styles", () => {
  it("insets the separator past the 32px avatar", () => {
    expect(classes(ephemeralRow())).toContain("[--inset-sep:calc(var(--space-4)_+_32px_+_var(--space-3))]");
  });

  it("tints the row while its link is pressed", () => {
    expect(classes(rowBox())).toContain("has-[a:active]:bg-hover");
  });

  it("falls back to a solid surface without blur or with reduced transparency", () => {
    expect(classes(avatar())).toEqual(expect.arrayContaining(["no-backdrop:bg-surface", "reduced-transparency:bg-surface"]));
  });
});
