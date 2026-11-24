import { describe, expect, it } from "vitest";
import { capsule, search, tabbar } from "./BottomNav.styles";

const classes = (value: string) => value.split(/\s+/);

describe("tab bar styles", () => {
  it("floats a glass capsule and a round search button", () => {
    expect(classes(capsule())).toEqual(expect.arrayContaining(["glass-chrome", "rounded-full", "border-glass-edge"]));
    expect(classes(search())).toEqual(expect.arrayContaining(["glass-chrome", "rounded-full"]));
  });

  it("hides while the selection toolbar or the keyboard is up", () => {
    const bar = classes(tabbar());
    expect(bar).toContain("[body:has([data-select-toolbar])_&]:hidden");
    expect(bar).toContain("coarse:[body:has(input:focus,textarea:focus,select:focus)_&]:hidden");
  });

  it("is select-none on the bar itself (its labels are controls)", () => {
    expect(classes(tabbar())).toContain("select-none");
  });
});
