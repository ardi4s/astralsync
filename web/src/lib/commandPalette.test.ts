import { describe, expect, it } from "vitest";
import { isPaletteShortcut, nextActive, rankCommands, scoreCommand, type Command } from "./commandPalette";

const commands: Command[] = [
  { id: "go-history", group: "Go to", label: "History" },
  { id: "go-bookmarks", group: "Go to", label: "Bookmarks" },
  { id: "add", group: "Actions", label: "Add bookmark", keywords: ["new", "save"] },
  { id: "bm-1", group: "Bookmarks", label: "GitHub", hint: "github.com" },
  { id: "bm-2", group: "Bookmarks", label: "Go by Example", hint: "gobyexample.com" },
];

describe("scoreCommand", () => {
  it("prefers prefix, then word start, then substring, then keywords", () => {
    expect(scoreCommand(commands[1], "book")).toBe(4);
    expect(scoreCommand(commands[2], "book")).toBe(3);
    expect(scoreCommand(commands[3], "hub")).toBe(2);
    expect(scoreCommand(commands[2], "new")).toBe(1);
    expect(scoreCommand(commands[0], "zzz")).toBe(0);
    expect(scoreCommand(commands[0], "  ")).toBe(1);
  });
});

describe("rankCommands", () => {
  it("keeps group order and sorts by score inside a group", () => {
    // "go": prefix of "Go by Example" (4) beats nothing in GitHub; "git" only matches GitHub.
    expect(rankCommands(commands, "go").map((c) => c.id)).toEqual(["bm-2"]);
    // "ex": word start in "Go by Example" (3) ranks above the hint-only match.
    expect(rankCommands([...commands, { id: "bm-3", group: "Bookmarks", label: "Docs", hint: "example.org" }], "ex").map((c) => c.id)).toEqual(["bm-2", "bm-3"]);
    expect(rankCommands(commands, "").map((c) => c.id)).toEqual(["go-history", "go-bookmarks", "add", "bm-1", "bm-2"]);
    // "b": word start in "Go by Example" (3) before the hint-only match "github.com" (1).
    expect(rankCommands(commands, "b").map((c) => c.id)).toEqual(["go-bookmarks", "add", "bm-2", "bm-1"]);
  });

  it("limits each group", () => {
    expect(rankCommands(commands, "", 1).map((c) => c.id)).toEqual(["go-history", "add", "bm-1"]);
  });
});

describe("keys", () => {
  it("moves the active row and wraps", () => {
    expect(nextActive("ArrowDown", 2, 3)).toBe(0);
    expect(nextActive("ArrowUp", 0, 3)).toBe(2);
    expect(nextActive("End", 0, 3)).toBe(2);
    expect(nextActive("Enter", 0, 3)).toBeNull();
    expect(nextActive("ArrowDown", 0, 0)).toBeNull();
  });

  it("opens with Cmd+K or Ctrl+K only", () => {
    const k = { key: "k", metaKey: false, ctrlKey: true, altKey: false, shiftKey: false };
    expect(isPaletteShortcut(k)).toBe(true);
    expect(isPaletteShortcut({ ...k, ctrlKey: false, metaKey: true, key: "K" })).toBe(true);
    expect(isPaletteShortcut({ ...k, ctrlKey: false })).toBe(false);
    expect(isPaletteShortcut({ ...k, shiftKey: true })).toBe(false);
  });
});
