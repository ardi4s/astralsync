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
    expect(scrollEdge()).toContain("var(--color-bg)_var(--as-edge-hold),");
  });

  it("ends 28px below the bar", () => {
    expect(scrollEdge()).toContain("[inset:0_0_-28px]");
  });
});

describe("iOS scroll edge effect", () => {
  it("drops the page-colour hold only in the installed iPhone app, where content goes under the status bar", async () => {
    const fsModule = "node:fs";
    const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as { readFileSync: (p: URL, e: string) => string };
    const css = readFileSync(new URL("../../../styles/pwa/safe-area.css", import.meta.url), "utf8");
    expect(css).toMatch(/--as-ios-edge-clear: 0px;/);
    expect(css).toMatch(/--as-edge-hold: calc\(env\(safe-area-inset-top\) \+ var\(--space-3\) \+ var\(--space-2\)\);/);
    expect(css).toMatch(/@supports \(-webkit-touch-callout: none\)[\s\S]*display-mode: standalone[\s\S]*--as-ios-edge-clear: 10px;\s*--as-edge-hold: 0px;/);
    expect(navbar()).toContain("min-h-[calc(44px+var(--space-3)+var(--space-1)+var(--as-ios-edge-clear))]");
  });
});

describe("navbar", () => {
  it("keeps the capsules and the bar title 12px under the status bar (iOS) or the top of the viewport (Android)", () => {
    expect(navbar()).toContain("pt-[calc(env(safe-area-inset-top)+var(--space-3)+var(--as-ios-edge-clear))]");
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
