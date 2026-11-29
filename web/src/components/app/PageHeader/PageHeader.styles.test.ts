import { describe, expect, it } from "vitest";
import { largeTitle, navbar, navbarTitle, scrollEdge } from "./PageHeader.styles";

/** The alpha of each stop in order: 100 for the page colour, N for `color-mix(... N%, transparent)`, 0 for transparent. */
function alphas(value: string): number[] {
  const body = value.match(/linear-gradient\((.*)\)\]/)?.[1] ?? "";
  const out: number[] = [];
  for (const match of body.matchAll(/(color-mix\(in_srgb,var\(--color-bg\)_(\d+)%,transparent\)|var\(--color-bg\)|transparent)_/g)) {
    out.push(match[2] ? Number(match[2]) : match[1] === "transparent" ? 0 : 100);
  }
  return out;
}

describe("scroll edge", () => {
  it("is the page colour with no blur and no glass, so the clear capsules still see content", () => {
    expect(scrollEdge()).toMatch(/linear-gradient\(to_bottom,var\(--color-bg\)/);
    expect(scrollEdge()).not.toMatch(/backdrop|blur|glass|mask/);
  });

  it("holds 100% at the top, then falls on a smooth S-curve to clear, never rising", () => {
    const a = alphas(scrollEdge());
    expect(a.length).toBeGreaterThanOrEqual(10);
    expect(a.slice(0, 2)).toEqual([100, 100]);
    expect(a[a.length - 1]).toBe(0);
    for (let i = 1; i < a.length; i++) expect(a[i]).toBeLessThanOrEqual(a[i - 1]);
    // Flat at both ends: the first and last steps of the fall are far smaller than the middle ones.
    const steps = a.slice(1).map((value, i) => a[i] - value).slice(1);
    const middle = Math.max(...steps);
    expect(steps[0]).toBeLessThan(middle / 3);
    expect(steps[steps.length - 1]).toBeLessThan(middle / 3);
  });

  it("keeps the hold at least 6px even where the inset is 0 (Android), so no cropped line shows at the edge, and holds to 45% of the layer so the bar title has a backing", () => {
    expect(scrollEdge()).toContain("max(env(safe-area-inset-top),6px,45%)");
  });
});

describe("navbar", () => {
  it("keeps the capsules 8px under the status bar on iOS and at least 16px from the top on Android (inset 0)", () => {
    expect(navbar()).toContain("pt-[max(calc(env(safe-area-inset-top)+var(--space-2)),var(--space-4))]");
  });
});

describe("titles", () => {
  it("sets the small bar title in the 17px semibold role, as an iOS inline title, and leaves the large title alone", () => {
    const small = navbarTitle().split(/\s+/);
    expect(small).toEqual(expect.arrayContaining(["text-phone-bar-title", "font-semibold"]));
    expect(small.some((c) => c.includes("heading-16"))).toBe(false);
    expect(largeTitle()).toBe("text-phone-title font-heavy");
  });
});
