import { describe, expect, it } from "vitest";
import { dialogFooter, dialogHeader, dialogPanel, dialogRoot, dialogTitle } from "./Modal.styles";

const classes = (value: string) => value.split(/\s+/);

describe("modal styles", () => {
  it("is a centred card on the web, glass at ≤960px and a floating bottom sheet at ≤640px", () => {
    const panel = classes(dialogPanel());
    expect(panel).toEqual(
      expect.arrayContaining(["rounded-md", "pwa:glass-thick", "pwa:corner-squircle-native", "max-[640px]:rounded-sheet", "max-[640px]:w-full"]),
    );
    expect(panel).not.toContain("glass-thick");
    expect(panel).not.toContain("pwa:rounded-lg");
    const root = classes(dialogRoot());
    expect(root).toContain("max-[640px]:[place-items:end_center]");
    expect(root).toContain("max-[640px]:p-2");
  });

  it("makes an alert a narrow centred card with two capsules side by side", () => {
    const panel = classes(dialogPanel({ alert: true }));
    expect(panel).toEqual(expect.arrayContaining(["max-[640px]:rounded-hero", "max-[640px]:text-center"]));
    expect(panel).not.toContain("max-[640px]:rounded-sheet");
    expect(classes(dialogRoot({ alert: true }))).toContain("max-[640px]:[place-items:center]");
    expect(classes(dialogFooter({ alert: true }))).toContain("max-[640px]:[&>*]:flex-1");
    expect(classes(dialogFooter({ alert: true }))).not.toContain("max-[640px]:flex-col-reverse");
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
