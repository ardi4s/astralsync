import { describe, expect, it } from "vitest";
import { menuItemDelay } from "./ActionMenu";

describe("popover item stagger", () => {
  it("steps by 15 ms and stops at 60 ms, like the CSS nth-child delays", () => {
    expect([0, 1, 2, 3, 4, 9].map(menuItemDelay)).toEqual([0, 0.015, 0.03, 0.045, 0.06, 0.06]);
  });
});
