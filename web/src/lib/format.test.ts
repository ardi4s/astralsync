import { describe, expect, it } from "vitest";
import { deviceSyncSummary, extractSharedUrl, normalizeHttpUrl, titleFromShare } from "./format";

describe("extractSharedUrl", () => {
  it("accepts a direct http URL", () => {
    expect(extractSharedUrl("https://example.com/article", null)).toBe(
      "https://example.com/article",
    );
  });

  it("accepts a direct https URL passed in the text field", () => {
    expect(extractSharedUrl(null, "https://example.com/post?q=1")).toBe(
      "https://example.com/post?q=1",
    );
  });

  it("extracts a URL from prose, as Chrome Android sometimes sends", () => {
    expect(
      extractSharedUrl(null, "AstralSync: read this https://example.com/a?b=1, then share it."),
    ).toBe("https://example.com/a?b=1");
  });

  it("prefers the url parameter when both are present", () => {
    expect(
      extractSharedUrl("https://example.com/one", "https://example.com/two"),
    ).toBe("https://example.com/one");
  });

  it("rejects non-http schemes", () => {
    expect(extractSharedUrl("javascript:alert(1)", "data:text/html,hi")).toBeNull();
    expect(extractSharedUrl("file:///etc/passwd", null)).toBeNull();
  });

  it("rejects text without a URL", () => {
    expect(extractSharedUrl(null, "Just a thought with no link")).toBeNull();
  });

  it("strips trailing prose punctuation and fragments", () => {
    expect(normalizeHttpUrl("https://example.com/page).")).toBe(
      "https://example.com/page",
    );
    expect(normalizeHttpUrl("https://example.com/page#section")).toBe(
      "https://example.com/page",
    );
  });
});

describe("titleFromShare", () => {
  it("uses the shared title when present", () => {
    expect(
      titleFromShare("A useful article", "https://example.com", "https://example.com"),
    ).toBe("A useful article");
  });

  it("removes the URL from shared text", () => {
    expect(
      titleFromShare(null, "A useful article https://example.com", "https://example.com"),
    ).toBe("A useful article");
  });

  it("falls back to the hostname", () => {
    expect(titleFromShare(null, null, "https://www.example.com/a")).toBe("example.com");
  });
});

describe("deviceSyncSummary", () => {
  const base = { strategy: "merge" as const, notifyOnly: false, pending: 0, ignored: 0, needsReview: false, reportedAt: "" };

  it("is empty before a browser reports", () => {
    expect(deviceSyncSummary(undefined)).toBe("");
  });

  it("describes the strategy, waiting changes and ignored items", () => {
    expect(deviceSyncSummary(base)).toBe("Two-way");
    expect(deviceSyncSummary({ ...base, strategy: "download", notifyOnly: true, pending: 3 })).toBe(
      "Receives only, asks first · 3 changes waiting",
    );
    expect(deviceSyncSummary({ ...base, strategy: "upload", pending: 1, ignored: 2 })).toBe(
      "Sends only · 1 change waiting · 2 skipped on purpose (see the extension's Sync tab)",
    );
    expect(deviceSyncSummary({ ...base, needsReview: true, pending: 9 })).toBe("Two-way · needs review: open the extension to apply or cancel");
  });
});
