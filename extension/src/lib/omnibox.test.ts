import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "./config";
import { destinationFor, escapeXml, highlight, searchBookmarks, searchUrl, suggestionsFrom } from "./omnibox";

const config = { ...DEFAULT_CONFIG, serverUrl: "https://vault.example.com/", deviceToken: "st_x" };

describe("escapeXml", () => {
  it("escapes the five predefined entities", () => {
    expect(escapeXml(`<a href="x">Tom & 'Jerry'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;");
  });
});

describe("highlight", () => {
  it("marks every word, ignoring case, and escapes the rest", () => {
    expect(highlight("Go & Rust Guide", "go guide")).toBe("<match>Go</match> &amp; Rust <match>Guide</match>");
  });

  it("prefers the longer word where two overlap", () => {
    expect(highlight("typescript", "type typescript")).toBe("<match>typescript</match>");
  });

  it("cannot be used to inject markup through the title or the query", () => {
    expect(highlight("<match>x</match>", "x")).toBe("&lt;match&gt;<match>x</match>&lt;/match&gt;");
    expect(highlight("a", "<")).toBe("a");
  });

  it("returns escaped text for an empty query", () => {
    expect(highlight("a < b", "  ")).toBe("a &lt; b");
  });
});

describe("suggestionsFrom", () => {
  const found = Array.from({ length: 8 }, (_, i) => ({ title: `Guide ${i}`, url: `https://docs.example/g${i}` }));

  it("returns at most five, with the address as content", () => {
    const out = suggestionsFrom(found, "guide", true);
    expect(out).toHaveLength(5);
    expect(out[0]?.content).toBe("https://docs.example/g0");
  });

  it("styles the dropdown for Chrome and keeps it plain for Firefox", () => {
    const chrome = suggestionsFrom([{ title: "Go Guide", url: "https://go.dev/doc" }], "go", true)[0]!;
    expect(chrome.description).toBe("<match>Go</match> Guide <dim>-</dim> <url>go.dev/doc</url>");
    const firefox = suggestionsFrom([{ title: "Tom & Jerry", url: "https://go.dev/" }], "go", false)[0]!;
    expect(firefox.description).toBe("Tom & Jerry - go.dev");
  });

  it("falls back to the address when a bookmark has no title, and escapes an address", () => {
    const out = suggestionsFrom([{ title: " ", url: "https://x.example/a?b=1&c=2" }], "", true)[0]!;
    expect(out.description).toContain("x.example/a");
    expect(suggestionsFrom([{ title: "t", url: "https://x.example/<b>" }], "", true)[0]!.description).not.toContain("<b>");
  });
});

describe("searchUrl and searchBookmarks", () => {
  it("opens the dashboard search with the text encoded, or the dashboard when empty", () => {
    expect(searchUrl(config, "go & rust")).toBe("https://vault.example.com/search?q=go%20%26%20rust");
    expect(searchUrl(config, "  ")).toBe("https://vault.example.com/");
  });

  it("asks the vault and keeps five", async () => {
    let asked = "";
    const fetchImpl = (async (url: string) => {
      asked = new URL(url).search;
      return new Response(JSON.stringify({ bookmarks: Array.from({ length: 9 }, (_, i) => ({ title: `t${i}`, url: `https://a.example/${i}` })) }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await searchBookmarks("a b", { config, fetchImpl })).toHaveLength(5);
    expect(asked).toBe("?q=a%20b");
  });

  it("returns nothing for empty text or an unreachable vault", async () => {
    expect(await searchBookmarks("  ", { config })).toEqual([]);
    const down = (async () => {
      throw new TypeError("x");
    }) as unknown as typeof fetch;
    expect(await searchBookmarks("a", { config, fetchImpl: down })).toEqual([]);
  });
});

describe("destinationFor", () => {
  const none = (async () => new Response(JSON.stringify({ bookmarks: [] }), { status: 200 })) as unknown as typeof fetch;

  it("opens an address that was offered as a suggestion", async () => {
    expect(await destinationFor("https://a.example/x", config, new Set(["https://a.example/x"]), none)).toBe("https://a.example/x");
  });

  it("opens an address the vault holds even after the service worker restarted", async () => {
    const has = (async () =>
      new Response(JSON.stringify({ bookmarks: [{ id: "1", url: "https://a.example/x", title: "t", description: "", folderId: "f", folderName: "F", tags: [] }] }), { status: 200 })) as unknown as typeof fetch;
    expect(await destinationFor("https://a.example/x", config, new Set(), has)).toBe("https://a.example/x");
  });

  it("searches, rather than navigates, for an address that is not a bookmark", async () => {
    expect(await destinationFor("https://evil.example/", config, new Set(), none)).toBe(
      "https://vault.example.com/search?q=https%3A%2F%2Fevil.example%2F",
    );
  });

  it("searches for plain words and opens the dashboard for nothing", async () => {
    expect(await destinationFor("go tour", config, new Set(), none)).toBe("https://vault.example.com/search?q=go%20tour");
    expect(await destinationFor("", config, new Set(), none)).toBe("https://vault.example.com/");
  });
});
