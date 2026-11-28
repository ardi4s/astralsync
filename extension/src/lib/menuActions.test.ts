import { describe, expect, it } from "vitest";
import { runMenuAction, targetOf, type MenuHooks } from "./menuActions";
import { parsePickerQuery, pickerQuery } from "./picker";

function hooks() {
  const calls: Array<[string, unknown]> = [];
  const h: MenuHooks = {
    save: async (link, tab) => void calls.push(["save", { link, tab: tab?.id }]),
    openPicker: async (args) => void calls.push(["picker", args]),
    openOptions: () => void calls.push(["options", null]),
  };
  return { calls, h };
}

const tab = { id: 7, windowId: 3, url: "https://page.example/a", title: "The page" };

describe("targetOf", () => {
  it("saves the link when one was clicked, without a title", () => {
    expect(targetOf({ menuItemId: "x", linkUrl: "https://link.example/z" }, tab)).toEqual({ url: "https://link.example/z" });
  });

  it("saves the page with its title otherwise", () => {
    expect(targetOf({ menuItemId: "x" }, tab)).toEqual({ url: "https://page.example/a", title: "The page" });
  });

  it("falls back to the page address the browser reports", () => {
    expect(targetOf({ menuItemId: "x", pageUrl: "https://p.example/" }, undefined).url).toBe("https://p.example/");
  });
});

describe("runMenuAction", () => {
  it("saves into the clicked folder", async () => {
    const { calls, h } = hooks();
    await runMenuAction({ menuItemId: "save:folder-1" }, tab, h);
    expect(calls).toEqual([["save", { link: { url: tab.url, title: tab.title, folderId: "folder-1" }, tab: 7 }]]);
  });

  it("saves into Stash when the id has no folder", async () => {
    const { calls, h } = hooks();
    await runMenuAction({ menuItemId: "save:" }, tab, h);
    expect((calls[0]?.[1] as { link: { folderId?: string } }).link.folderId).toBeUndefined();
  });

  it("opens the picker for New folder and More folders, carrying the link and the tab", async () => {
    const { calls, h } = hooks();
    await runMenuAction({ menuItemId: "new-folder", linkUrl: "https://l.example/" }, tab, h);
    await runMenuAction({ menuItemId: "more-folders" }, tab, h);
    expect(calls[0]).toEqual(["picker", { mode: "new", url: "https://l.example/", tabId: 7 }]);
    expect(calls[1]).toEqual(["picker", { mode: "choose", url: tab.url, title: tab.title, tabId: 7 }]);
  });

  it("routes save-all-tabs and pair, and ignores submenu parents", async () => {
    const { calls, h } = hooks();
    await runMenuAction({ menuItemId: "save-all-tabs" }, tab, h);
    await runMenuAction({ menuItemId: "pair" }, tab, h);
    await runMenuAction({ menuItemId: "dir:abc" }, tab, h);
    expect(calls).toEqual([["picker", { mode: "tabs", windowId: 3 }], ["options", null]]);
  });
});

describe("picker query", () => {
  it("round-trips, including characters that need escaping", () => {
    const args = { mode: "new" as const, url: "https://a.example/p?q=1&r=2#x", title: "A & B = C", tabId: 12 };
    expect(parsePickerQuery(pickerQuery(args))).toEqual(args);
  });

  it("carries the window for Save all tabs", () => {
    expect(parsePickerQuery(pickerQuery({ mode: "tabs", windowId: 9 }))).toEqual({ mode: "tabs", windowId: 9 });
    expect(parsePickerQuery("mode=tabs")).toEqual({ mode: "tabs", windowId: undefined });
  });

  it("rejects a missing url or an unknown mode, and a tab id that is not a number", () => {
    expect(parsePickerQuery("mode=new")).toBeNull();
    expect(parsePickerQuery("mode=evil&url=https://a.example/")).toBeNull();
    expect(parsePickerQuery("mode=choose&url=https://a.example/&tab=abc")).toEqual({ mode: "choose", url: "https://a.example/", title: undefined, tabId: undefined });
  });
});
