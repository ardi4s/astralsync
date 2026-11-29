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

  it("holds the page colour only to 8px into the capsules, so their glass sees content below that", () => {
    expect(scrollEdge()).toContain("var(--color-bg)_calc(env(safe-area-inset-top)_+_var(--space-4)),");
  });

  it("ends 28px below the bar", () => {
    expect(scrollEdge()).toContain("[inset:0_0_-28px]");
  });
});

describe("browser tab", () => {
  it("has no scroll edge in a browser tab, where the status bar is the browser's colour, and gives the bar title a halo instead", () => {
    expect(scrollEdge()).toContain("in-tab:hidden");
    expect(navbarTitle()).toMatch(/in-tab:\[filter:drop-shadow\(.*var\(--color-bg\)/);
  });
});

describe("navbar", () => {
  it("keeps the capsules and the bar title 8px under the status bar (iOS) or the top of the viewport (Android)", () => {
    expect(navbar()).toContain("pt-[calc(env(safe-area-inset-top)+var(--space-2))]");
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
