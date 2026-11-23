import { describe, expect, it } from "vitest";
import { pageSearchFor, withQuery } from "./pageSearch";

describe("pageSearchFor", () => {
  it("filters list pages in place", () => {
    expect(pageSearchFor("/bookmarks")).toMatchObject({ filtersPage: true, placeholder: "Search bookmarks" });
    expect(pageSearchFor("/history")).toMatchObject({ filtersPage: true, placeholder: "Search history" });
    expect(pageSearchFor("/tabs")).toMatchObject({ filtersPage: true, placeholder: "Search open tabs" });
    expect(pageSearchFor("/bookmarks/x").filtersPage).toBe(true);
  });

  it("opens /search everywhere else", () => {
    for (const path of ["/", "/devices", "/settings", "/search", "/bookmarksx"]) {
      expect(pageSearchFor(path).filtersPage).toBe(false);
    }
  });
});

describe("withQuery", () => {
  it("sets, trims and removes q while keeping other params", () => {
    expect(withQuery("?folder=a", " github ")).toBe("?folder=a&q=github");
    expect(withQuery("?folder=a&q=old", "")).toBe("?folder=a");
    expect(withQuery("", "  ")).toBe("");
    expect(withQuery("?q=a", "b c")).toBe("?q=b+c");
  });
});
