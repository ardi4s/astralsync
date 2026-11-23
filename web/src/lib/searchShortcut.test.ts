import { describe, expect, it } from "vitest";
import { isSearchShortcut } from "./searchShortcut";

const key = (overrides: Partial<Parameters<typeof isSearchShortcut>[0]> = {}) => ({
  key: "/",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  target: { tagName: "BODY" } as unknown as EventTarget,
  ...overrides,
});

describe("isSearchShortcut", () => {
  it("accepts a plain slash outside text fields", () => {
    expect(isSearchShortcut(key())).toBe(true);
    expect(isSearchShortcut(key({ target: null }))).toBe(true);
  });

  it("ignores other keys and modifiers", () => {
    expect(isSearchShortcut(key({ key: "?" }))).toBe(false);
    expect(isSearchShortcut(key({ ctrlKey: true }))).toBe(false);
    expect(isSearchShortcut(key({ metaKey: true }))).toBe(false);
  });

  it("leaves typing alone", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(isSearchShortcut(key({ target: { tagName } as unknown as EventTarget }))).toBe(false);
    }
    expect(isSearchShortcut(key({ target: { tagName: "DIV", isContentEditable: true } as unknown as EventTarget }))).toBe(false);
  });
});
