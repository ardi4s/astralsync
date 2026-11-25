import { describe, expect, it } from "vitest";
import { parseScope, scopeIncludes } from "./searchScope";

describe("parseScope", () => {
  it("accepts the four scopes", () => {
    expect(["all", "bookmarks", "history", "tabs"].map(parseScope)).toEqual(["all", "bookmarks", "history", "tabs"]);
  });

  it("falls back to everything for a missing or unknown value", () => {
    expect(parseScope(null)).toBe("all");
    expect(parseScope(undefined)).toBe("all");
    expect(parseScope("folders")).toBe("all");
  });
});

describe("scopeIncludes", () => {
  it("All covers every section; a single scope covers only itself", () => {
    expect(scopeIncludes("all", "tabs")).toBe(true);
    expect(scopeIncludes("history", "history")).toBe(true);
    expect(scopeIncludes("history", "bookmarks")).toBe(false);
    expect(scopeIncludes("bookmarks", "tabs")).toBe(false);
  });
});
