import { describe, expect, it } from "vitest";
import { floatingGlass } from "../../app/FloatingGlass/FloatingGlass.styles";
import { dialogBackdrop, dialogFooter, dialogHeader, dialogPanel, dialogRoot, dialogTitle } from "./Modal.styles";

const classes = (value: string) => value.split(/\s+/);

describe("modal styles", () => {
  it("is a centred card on the web, glass at ≤960px and a floating bottom sheet at ≤640px", () => {
    const panel = classes(dialogPanel());
    expect(panel).toEqual(
      expect.arrayContaining(["rounded-md", "pwa:glass-floating", "pwa:corner-squircle-native", "max-[640px]:rounded-sheet", "max-[640px]:w-full"]),
    );
    expect(panel).not.toContain("glass-floating");
    expect(panel).not.toContain("pwa:glass-thick");
    expect(panel).not.toContain("pwa:rounded-lg");
    const root = classes(dialogRoot());
    expect(root).toContain("max-[640px]:[place-items:end_center]");
    expect(root).toContain("max-[640px]:p-2");
  });

  it("makes the sheet the same glass as the tab bar: clear fill, glass edge, no fill of its own", () => {
    const panel = classes(dialogPanel());
    // `glass-floating` and `border-glass-edge` come from the shared material; the sheet keeps its deeper shadow.
    const material = floatingGlass.join(" ").split(/\s+/).filter((c) => c === "glass-floating" || c === "border-glass-edge");
    expect(material).toEqual(["glass-floating", "border-glass-edge"]);
    expect(panel).toEqual(expect.arrayContaining(material.map((c) => `pwa:${c}`)));
    expect(panel.filter((c) => /^(pwa:)?bg-/.test(c) && c !== "bg-surface-overlay")).toEqual([]);
  });

  it("does not dim the page behind a phone sheet, but does behind an alert", () => {
    expect(classes(dialogBackdrop())).toContain("max-[640px]:bg-transparent");
    expect(classes(dialogBackdrop({ alert: true }))).not.toContain("max-[640px]:bg-transparent");
  });

  it("keeps the denser glass on an alert, which is mostly text", () => {
    const panel = classes(dialogPanel({ alert: true }));
    expect(panel).toContain("pwa:glass-thick");
    expect(panel).not.toContain("pwa:glass-floating");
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
