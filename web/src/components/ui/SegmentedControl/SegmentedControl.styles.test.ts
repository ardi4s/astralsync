import { describe, expect, it } from "vitest";
import { segmentedItem, segmentedPill, segmentedTrack } from "./SegmentedControl.styles";

const classes = (value: string) => value.split(/\s+/);

describe("segmented control styles", () => {
  it("uses a bordered track on the web and a glass track on the PWA", () => {
    const track = classes(segmentedTrack());
    expect(track).toEqual(expect.arrayContaining(["web:border-border", "pwa:glass-track", "pwa:rounded-full"]));
    expect(track).not.toContain("glass-track");
  });

  it("marks the checked segment through aria-checked, never a class", () => {
    const item = classes(segmentedItem());
    expect(item).toEqual(expect.arrayContaining(["aria-checked:text-text", "relative", "z-1"]));
  });

  it("paints the selection with one sliding pill, the look the checked segment had", () => {
    const pill = classes(segmentedPill());
    expect(pill).toEqual(expect.arrayContaining(["web:bg-bg", "web:border-border-strong", "pwa:bg-glass-thick", "pwa:shadow-glass-card"]));
    // The segments stay transparent so the pill shows through.
    expect(classes(segmentedItem()).some((name) => name.includes("aria-checked:bg-"))).toBe(false);
  });
});
