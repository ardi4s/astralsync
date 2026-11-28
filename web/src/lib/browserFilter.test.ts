import { describe, expect, it } from "vitest";
import {
  VAULT_ID,
  bookmarkBrowser,
  browserChips,
  filterBookmarksByBrowser,
  filterByBrowser,
  parseBrowser,
} from "./browserFilter";

const row = (deviceId: string, deviceName = "") => ({ deviceId, deviceName });

describe("browser chips", () => {
  it("makes one chip per browser, most rows first, then by name", () => {
    const chips = browserChips([row("b", "Dia on Windows"), row("a", "Chrome on Windows"), row("b", "Dia on Windows"), row("c", "Arc")]);
    expect(chips).toEqual([
      { id: "b", name: "Dia on Windows", count: 2 },
      { id: "c", name: "Arc", count: 1 },
      { id: "a", name: "Chrome on Windows", count: 1 },
    ]);
  });

  it("puts bookmarks no browser saved under the Vault", () => {
    expect(browserChips([row(""), row(""), row("a", "Chrome on Windows")])).toEqual([
      { id: VAULT_ID, name: "Vault", count: 2 },
      { id: "a", name: "Chrome on Windows", count: 1 },
    ]);
    expect(bookmarkBrowser({ deviceId: "" })).toBe(VAULT_ID);
    expect(bookmarkBrowser({ deviceId: "a" })).toBe("a");
  });

  it("names a browser without a name, so the chip is never empty", () => {
    expect(browserChips([row("a", "")])[0].name).toBe("Unknown browser");
  });

  it("filters bookmarks, including the vault, and keeps everything for \"\"", () => {
    const rows = [row("a"), row(""), row("b")];
    expect(filterBookmarksByBrowser(rows, "")).toHaveLength(3);
    expect(filterBookmarksByBrowser(rows, "a")).toEqual([row("a")]);
    expect(filterBookmarksByBrowser(rows, VAULT_ID)).toEqual([row("")]);
  });

  it("filters history and tab rows by their device", () => {
    const rows = [row("a"), row("b")];
    expect(filterByBrowser(rows, "b")).toEqual([row("b")]);
    expect(filterByBrowser(rows, "")).toBe(rows);
  });

  it("reads the device parameter", () => {
    expect(parseBrowser(null)).toBe("");
    expect(parseBrowser(" abc ")).toBe("abc");
  });
});
