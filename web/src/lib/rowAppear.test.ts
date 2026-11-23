import { describe, expect, it } from "vitest";
import { appearDelay } from "./motion";
import { siblingIndex } from "./rowAppear";

describe("row appear stagger", () => {
  it("uses the position among siblings, like nth-child did", () => {
    const children: object[] = [{}, {}, {}];
    const parent = { children } as unknown as HTMLElement;
    const element = children[2] as Element;
    Object.defineProperty(element, "parentElement", { value: parent });
    expect(siblingIndex(element)).toBe(2);
    expect(siblingIndex({ parentElement: null } as unknown as Element)).toBe(0);
  });

  it("caps at 168 ms (the 8th row and later), as the CSS did", () => {
    expect([0, 1, 7, 8, 30].map(appearDelay)).toEqual([0, 24, 168, 168, 168]);
  });
});
