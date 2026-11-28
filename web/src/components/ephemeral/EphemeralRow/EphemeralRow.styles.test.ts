import { describe, expect, it } from "vitest";
import { letter } from "../SiteAvatar/SiteAvatar.styles";
import { ephemeralRow, rowBox } from "./EphemeralRow.styles";

const classes = (value: string) => value.split(/\s+/);

describe("ephemeral row styles", () => {
  it("keeps the row a block so the swipe layer fills it", () => {
    expect(classes(ephemeralRow())).toContain("block");
  });

  it("tints the row while its link is pressed", () => {
    expect(classes(rowBox())).toContain("has-[a:active]:bg-hover");
  });

  it("draws the host's first letter plainly: the grey disc comes from the list row", () => {
    const value = classes(letter());
    expect(value).toContain("font-bold");
    expect(value.join(" ")).not.toMatch(/border|glass/);
  });
});
