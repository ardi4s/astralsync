import { describe, expect, it } from "vitest";
import { segmentedItem, segmentedTrack } from "./SegmentedControl.styles";

const classes = (value: string) => value.split(/\s+/);

describe("segmented control styles", () => {
  it("uses a bordered track on the web and a glass track on the PWA", () => {
    const track = classes(segmentedTrack());
    expect(track).toEqual(expect.arrayContaining(["web:border-border", "pwa:glass-track", "pwa:rounded-full"]));
    expect(track).not.toContain("glass-track");
  });

  it("marks the checked segment through aria-checked, never a class", () => {
    const item = classes(segmentedItem());
    expect(item).toEqual(expect.arrayContaining(["web:aria-checked:bg-bg", "pwa:aria-checked:bg-glass-thick"]));
  });
});
