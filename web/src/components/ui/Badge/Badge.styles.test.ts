import { describe, expect, it } from "vitest";
import { badge } from "./Badge.styles";

const classes = (value: string) => value.split(/\s+/);

describe("badge styles", () => {
  it("defaults to neutral", () => {
    expect(badge()).toBe(badge({ variant: "neutral" }));
  });

  it("is a flat grey fill without glass or outline for the neutral badge on the PWA", () => {
    expect(classes(badge({ variant: "neutral" }))).toContain("pwa:bg-field");
    expect(classes(badge({ variant: "neutral" }))).toContain("pwa:border-transparent");
    expect(classes(badge({ variant: "neutral" }))).not.toContain("pwa:glass-thin");
    expect(classes(badge({ variant: "info" }))).not.toContain("pwa:bg-field");
  });

  it("tints status variants and dashes the ai one", () => {
    expect(classes(badge({ variant: "danger" }))).toEqual(
      expect.arrayContaining(["bg-danger-bg", "text-danger-text", "border-transparent"]),
    );
    expect(classes(badge({ variant: "ai" }))).toEqual(expect.arrayContaining(["border-dashed", "border-border-strong"]));
  });

  it("never animates through CSS transitions", () => {
    expect(classes(badge()).filter((c) => c.includes("transition"))).toEqual([]);
  });
});
