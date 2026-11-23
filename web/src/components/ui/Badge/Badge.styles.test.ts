import { describe, expect, it } from "vitest";
import { badge } from "./Badge.styles";

const classes = (value: string) => value.split(/\s+/);

describe("badge styles", () => {
  it("defaults to neutral", () => {
    expect(badge()).toBe(badge({ variant: "neutral" }));
  });

  it("uses thin glass only for the neutral badge on the PWA", () => {
    expect(classes(badge({ variant: "neutral" }))).toContain("pwa:glass-thin");
    expect(classes(badge({ variant: "info" }))).not.toContain("pwa:glass-thin");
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
