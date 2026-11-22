import { describe, expect, it } from "vitest";
import {
  RECENT_SEARCHES_KEY,
  addRecentSearch,
  clearRecentSearches,
  readRecentSearches,
} from "./recentSearches";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  };
}

describe("recentSearches", () => {
  it("returns newest first and ignores blank queries", () => {
    const s = memory();
    addRecentSearch("go", s);
    addRecentSearch("   ", s);
    expect(addRecentSearch(" rust ", s)).toEqual(["rust", "go"]);
  });

  it("dedupes case-insensitively and moves the match to the front", () => {
    const s = memory();
    addRecentSearch("Go", s);
    addRecentSearch("rust", s);
    expect(addRecentSearch("go", s)).toEqual(["go", "rust"]);
  });

  it("keeps at most 8", () => {
    const s = memory();
    for (let i = 1; i <= 12; i++) addRecentSearch(`q${i}`, s);
    const list = readRecentSearches(s);
    expect(list).toHaveLength(8);
    expect(list[0]).toBe("q12");
    expect(list[7]).toBe("q5");
  });

  it("clears the single key", () => {
    const s = memory();
    addRecentSearch("a", s);
    expect(clearRecentSearches(s)).toEqual([]);
    expect(s.data.has(RECENT_SEARCHES_KEY)).toBe(false);
  });

  it("survives corrupt storage and missing storage", () => {
    const s = memory();
    s.setItem(RECENT_SEARCHES_KEY, "{nope");
    expect(readRecentSearches(s)).toEqual([]);
    s.setItem(RECENT_SEARCHES_KEY, JSON.stringify([1, "ok", ""]));
    expect(readRecentSearches(s)).toEqual(["ok"]);
    expect(addRecentSearch("x", null)).toEqual(["x"]);
  });
});
