import { describe, expect, it } from "vitest";
import { selectCheckbox, selectHit } from "./SelectBox.styles";

const classes = (value: string) => value.split(/\s+/);

describe("select box styles", () => {
  it("the round checkbox is the iOS circle on the PWA, with touch sizing only on the web", () => {
    const round = classes(selectCheckbox({ look: "round" }));
    expect(round).toEqual(expect.arrayContaining(["pwa:size-6", "pwa:rounded-full", "pwa:appearance-none", "web:coarse:size-[22px]"]));
    expect(round).not.toContain("coarse:size-[22px]");
  });

  it("the plain checkbox grows to 22px on touch screens", () => {
    expect(classes(selectCheckbox({ look: "plain" }))).toContain("coarse:size-[22px]");
  });

  it("the chip over a cover is round glass on the PWA and widens its tap area on touch", () => {
    const chip = classes(selectHit({ kind: "chip" }));
    expect(chip).toEqual(expect.arrayContaining(["absolute", "pwa:glass-thin", "coarse:after:absolute"]));
  });
});
