import { describe, expect, it } from "vitest";
import { isSyncableUrl, normalizeUrl } from "./url";

describe("normalizeUrl", () => {
  it("treats an empty path and a slash as the same address", () => {
    expect(normalizeUrl("https://Example.com")).toBe(normalizeUrl("https://example.com/"));
  });

  it("drops fragments, default ports and trailing slashes", () => {
    expect(normalizeUrl("https://example.com:443/a/#top")).toBe("https://example.com/a");
  });

  it("keeps the query", () => {
    expect(normalizeUrl("https://example.com/a?x=1")).not.toBe(normalizeUrl("https://example.com/a?x=2"));
  });
});

describe("isSyncableUrl", () => {
  it("accepts http and https only", () => {
    expect(isSyncableUrl("https://example.com")).toBe(true);
    expect(isSyncableUrl("http://example.com/x")).toBe(true);
    for (const bad of ["javascript:alert(1)", "chrome://settings", "file:///etc/passwd", "about:blank", "data:text/plain,hi", "", undefined]) {
      expect(isSyncableUrl(bad)).toBe(false);
    }
  });
});
