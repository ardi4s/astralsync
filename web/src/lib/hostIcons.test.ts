import { describe, expect, it } from "vitest";
import { hostIconMap, iconForUrl } from "./hostIcons";

const bookmark = (url: string, faviconUrl: string) => ({ url, faviconUrl });

describe("host icons", () => {
  const icons = hostIconMap([
    bookmark("https://www.github.com/ardi4s/astralsync", "/api/bookmarks/1/favicon?v=a"),
    bookmark("https://github.com/other", "/api/bookmarks/2/favicon?v=b"),
    bookmark("https://nofavicon.example.com/", ""),
    bookmark("https://mail.google.com/", "/api/bookmarks/3/favicon?v=c"),
  ]);

  it("matches a page to a bookmark on the same host, ignoring www", () => {
    expect(iconForUrl(icons, "https://github.com/anything")).toBe("/api/bookmarks/1/favicon?v=a");
    expect(iconForUrl(icons, "https://www.github.com/x")).toBe("/api/bookmarks/1/favicon?v=a");
  });

  it("does not match a different subdomain", () => {
    expect(iconForUrl(icons, "https://google.com/")).toBe("");
    expect(iconForUrl(icons, "https://mail.google.com/inbox")).toBe("/api/bookmarks/3/favicon?v=c");
  });

  it("skips bookmarks without a cached icon and unknown hosts", () => {
    expect(iconForUrl(icons, "https://nofavicon.example.com/")).toBe("");
    expect(iconForUrl(icons, "https://unknown.example.org/")).toBe("");
  });
});
