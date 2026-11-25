import { describe, expect, it } from "vitest";
import { capsule, edge, mini, search, tabbar } from "./BottomNav.styles";

const classes = (value: string) => value.split(/\s+/);

describe("tab bar styles", () => {
  it("floats a glass capsule and a round search button", () => {
    expect(classes(capsule())).toEqual(expect.arrayContaining(["glass-floating", "rounded-full", "border-glass-edge", "shadow-float"]));
    expect(classes(search())).toEqual(expect.arrayContaining(["glass-floating", "rounded-full"]));
  });

  it("hides while the selection toolbar or the keyboard is up", () => {
    const bar = classes(tabbar());
    expect(bar).toContain("[body:has([data-select-toolbar])_&]:hidden");
    expect(bar).toContain("coarse:[body:has(input:focus,textarea:focus,select:focus)_&]:hidden");
  });

  it("is select-none on the bar itself (its labels are controls)", () => {
    expect(classes(tabbar())).toContain("select-none");
  });

  it("deepens the shadow with opacity only, once content scrolls under the bar", () => {
    for (const value of [capsule(), search(), mini()]) {
      const list = classes(value);
      expect(list).toEqual(expect.arrayContaining(["after:shadow-float-deep", "after:opacity-0", "data-[scrolled=true]:after:opacity-100"]));
      expect(list.some((name) => name.startsWith("transition-[") && name.includes("shadow"))).toBe(false);
    }
  });

  it("shrinks to a compact glass capsule, and fades content out under the bar", () => {
    expect(classes(mini())).toEqual(expect.arrayContaining(["glass-floating", "rounded-full", "shadow-float"]));
    // A soft fade, never solid and never a blur: the glass bar above it must still see the content.
    expect(classes(edge())).toEqual(expect.arrayContaining(["bg-linear-to-t", "from-bg/70", "to-transparent"]));
    expect(classes(edge())).not.toContain("from-bg");
    expect(edge()).not.toMatch(/backdrop|blur/);
  });
});
