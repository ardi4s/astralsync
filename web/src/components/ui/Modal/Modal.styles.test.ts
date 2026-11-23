import { describe, expect, it } from "vitest";
import { dialogFooter, dialogHeader, dialogPanel, dialogRoot, dialogTitle } from "./Modal.styles";

const classes = (value: string) => value.split(/\s+/);

describe("modal styles", () => {
  it("is a centred card on the web, glass at ≤960px and a bottom sheet at ≤640px", () => {
    const panel = classes(dialogPanel());
    expect(panel).toEqual(expect.arrayContaining(["rounded-md", "pwa:glass-thick", "pwa:rounded-lg", "max-[640px]:w-full"]));
    expect(panel).not.toContain("glass-thick");
    expect(classes(dialogRoot())).toContain("max-[640px]:[place-items:end_center]");
  });

  it("stacks the footer with the primary action first on phones", () => {
    expect(classes(dialogFooter())).toContain("max-[640px]:flex-col-reverse");
  });

  it("switches header and title for the Cancel/Done bar", () => {
    expect(classes(dialogHeader({ bar: true }))).toContain("grid");
    expect(classes(dialogHeader())).toContain("flex");
    expect(classes(dialogTitle({ bar: true }))).toContain("text-center");
    expect(classes(dialogTitle())).toContain("text-[20px]/[26px]");
  });

  it("never animates through CSS transitions (the sheet animation is legacy until task 4)", () => {
    expect(classes(dialogPanel()).filter((c) => c.includes("transition") || c.includes("animate"))).toEqual([]);
  });
});
