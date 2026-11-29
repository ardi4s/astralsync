import { describe, expect, it } from "vitest";
import { libraryUrl } from "./libraryUrl";

describe("libraryUrl", () => {
  it("opens the folder in the vault's Library", () => {
    expect(libraryUrl("https://vault.example/", "f 1")).toBe("https://vault.example/bookmarks?folder=f%201");
  });
  it("falls back to the Stash", () => {
    expect(libraryUrl("https://vault.example", "")).toBe("https://vault.example/bookmarks?folder=stash");
  });
});
