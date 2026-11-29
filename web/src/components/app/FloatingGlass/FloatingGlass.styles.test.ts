import { describe, expect, it } from "vitest";
import { capsule, mini, search } from "../BottomNav/BottomNav.styles";
import { navbarSide } from "../PageHeader/PageHeader.styles";
import { floatingGlass } from "./FloatingGlass.styles";

const tokens = (value: string) => value.split(/\s+/).filter(Boolean);
const material = tokens(floatingGlass.join(" "));
// The top capsules write each class with `not-empty:` (they are empty until a page fills them).
const withoutNotEmpty = (value: string) => tokens(value.replaceAll("not-empty:", ""));

describe("floating glass is one material", () => {
  it("is clear glass with a glass edge and the float shadow", () => {
    expect(material).toEqual(expect.arrayContaining(["glass-floating", "border-glass-edge", "shadow-float"]));
  });

  for (const [name, value] of [
    ["tab bar capsule", capsule()],
    ["compact tab bar", mini()],
    ["Search button", search()],
  ] as const) {
    it(`${name} carries all of it`, () => {
      expect(tokens(value)).toEqual(expect.arrayContaining(material));
    });
  }

  it("the navigation-bar capsules carry all of it, so top, tab bar and Search match", () => {
    expect(withoutNotEmpty(navbarSide({ side: "start" }))).toEqual(expect.arrayContaining(material));
    expect(withoutNotEmpty(navbarSide({ side: "end" }))).toEqual(expect.arrayContaining(material));
  });

  it("the top capsules keep the same shadow while content scrolls under them", () => {
    expect(navbarSide({ side: "end" })).not.toMatch(/shadow-float-deep|data-\[scrolled=true\]/);
  });

  it("none of them sets its own fill or shadow on top of it", () => {
    for (const value of [capsule(), mini(), search(), navbarSide({ side: "start" })]) {
      expect(value).not.toMatch(/(^|\s)(not-empty:)?(bg-|shadow-glass)/);
    }
  });
});
