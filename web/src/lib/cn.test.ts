import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("keeps a type role and a text color together", () => {
    expect(cn("text-label-13", "text-text-muted")).toBe("text-label-13 text-text-muted");
  });

  it("lets the later type role win", () => {
    expect(cn("text-label-13", "text-heading-32")).toBe("text-heading-32");
  });

  it("merges per variant", () => {
    expect(cn("p-2 pwa:p-4", "pwa:p-3")).toBe("p-2 pwa:p-3");
    expect(cn("web:font-medium", "pwa:font-semibold")).toBe("web:font-medium pwa:font-semibold");
  });

  it("treats glass materials as one group", () => {
    expect(cn("pwa:glass-card", "pwa:glass-thick")).toBe("pwa:glass-thick");
  });

  it("drops falsy values", () => {
    expect(cn("a", false, null, undefined, { b: true, c: false })).toBe("a b");
  });
});
