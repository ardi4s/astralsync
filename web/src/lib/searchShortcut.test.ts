import { describe, expect, it } from "vitest";
import { isHelpShortcut, isSearchShortcut } from "./searchShortcut";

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

describe("isHelpShortcut", () => {
  it("opens on a question mark, however the keyboard reports it", () => {
    expect(isHelpShortcut(key({ key: "?" }))).toBe(true);
    expect(isHelpShortcut(key({ key: "/", shiftKey: true }))).toBe(true);
  });

  it("is not the search shortcut, and the search shortcut is not it", () => {
    expect(isHelpShortcut(key())).toBe(false);
    expect(isSearchShortcut(key({ key: "/", shiftKey: true }))).toBe(false);
  });

  it("leaves typing and modifiers alone", () => {
    expect(isHelpShortcut(key({ key: "?", target: { tagName: "INPUT" } as unknown as EventTarget }))).toBe(false);
    expect(isHelpShortcut(key({ key: "?", ctrlKey: true }))).toBe(false);
  });
});
