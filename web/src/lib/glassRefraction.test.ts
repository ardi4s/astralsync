import { describe, expect, it } from "vitest";
import { isChromiumEngine, supportsRefraction } from "./glassRefraction";

const chromium = { userAgentData: { brands: [{ brand: "Not A Brand" }, { brand: "Chromium" }] } };
const yes = { supports: () => true };
const no = { supports: () => false };

describe("supportsRefraction", () => {
  it("is on for Chromium that parses url() backdrop filters", () => {
    expect(supportsRefraction(chromium, yes)).toBe(true);
  });

  it("is off without userAgentData (Safari, Firefox)", () => {
    expect(isChromiumEngine({})).toBe(false);
    expect(supportsRefraction({}, yes)).toBe(false);
    expect(supportsRefraction(undefined, yes)).toBe(false);
  });

  it("is off when the engine rejects the filter", () => {
    expect(supportsRefraction(chromium, no)).toBe(false);
    expect(supportsRefraction(chromium, undefined)).toBe(false);
  });
});
