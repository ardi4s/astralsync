import { describe, expect, it } from "vitest";
import { BrowserLocalTree, OutsideRootError, type BookmarksApi, type BrowserNode } from "./browserTree";

/** A fake `browser.bookmarks` with a root, a sync folder and a personal folder beside it. */
function fakeBookmarks() {
  type N = { id: string; parentId?: string; title: string; url?: string; children: string[] };
  const nodes = new Map<string, N>();
  let next = 100;
  const add = (id: string, parentId: string | undefined, title: string, url?: string) => {
    nodes.set(id, { id, parentId, title, url, children: [] });
    if (parentId) nodes.get(parentId)!.children.push(id);
  };
  add("0", undefined, "");
  add("2", "0", "Other bookmarks");
  add("sync", "2", "AstralSync");
  add("personal", "2", "Personal");
  add("secret", "personal", "Bank", "https://bank.example/");
  add("inside", "sync", "Docs");
  add("b1", "inside", "One", "https://example.com/1");
  add("b2", "inside", "Two", "https://example.com/2");
  add("b3", "inside", "Three", "https://example.com/3");
  const view = (id: string): BrowserNode => {
    const n = nodes.get(id)!;
    return { id: n.id, parentId: n.parentId, title: n.title, url: n.url, children: n.url ? undefined : n.children.map(view) };
  };
  const calls: string[] = [];
  const api: BookmarksApi = {
    getSubTree: async (id) => (nodes.has(id) ? [view(id)] : []),
    getChildren: async (id) => nodes.get(id)!.children.map(view),
    get: async (id) => {
      if (!nodes.has(id)) throw new Error("not found");
      const n = nodes.get(id)!;
      return [{ id: n.id, parentId: n.parentId, title: n.title, url: n.url }];
    },
    create: async ({ parentId, title, url }) => {
      calls.push(`create ${parentId}`);
      const id = `n${++next}`;
      add(id, parentId, title, url);
      return view(id);
    },
    update: async (id, changes) => {
      calls.push(`update ${id}`);
      Object.assign(nodes.get(id)!, changes);
      return view(id);
    },
    move: async (id, { parentId, index }) => {
      calls.push(`move ${id}`);
      const n = nodes.get(id)!;
      const old = nodes.get(n.parentId!)!;
      const from = old.children.indexOf(id);
      old.children.splice(from, 1);
      // Chrome semantics: the index counts the item still in place when moving within one folder.
      let at = index ?? nodes.get(parentId)!.children.length;
      if (old.id === parentId && from < at) at -= 1;
      nodes.get(parentId)!.children.splice(at, 0, id);
      n.parentId = parentId;
      return view(id);
    },
    remove: async (id) => {
      calls.push(`remove ${id}`);
      const n = nodes.get(id)!;
      const parent = nodes.get(n.parentId!)!;
      parent.children.splice(parent.children.indexOf(id), 1);
      nodes.delete(id);
    },
  };
  return { api, nodes, calls };
}

describe("BrowserLocalTree", () => {
  it("reads only the sync folder", async () => {
    const { api } = fakeBookmarks();
    const tree = new BrowserLocalTree("sync", api);
    const root = await tree.read();
    expect(JSON.stringify(root)).not.toContain("Bank");
    expect(root.children?.[0]?.children?.map((child) => child.title)).toEqual(["One", "Two", "Three"]);
  });

  it("refuses every write outside the sync folder and writes nothing", async () => {
    const { api, calls } = fakeBookmarks();
    const tree = new BrowserLocalTree("sync", api);
    await tree.read();
    const attempts: Array<() => Promise<unknown>> = [
      () => tree.createBookmark("personal", "x", "https://x.example/"),
      () => tree.createFolder("2", "x"),
      () => tree.createFolder("0", "x"),
      () => tree.update("secret", { title: "pwned" }),
      () => tree.move("secret", "sync", 0),
      () => tree.move("b1", "personal", 0),
      () => tree.remove("secret", "bookmark"),
      () => tree.remove("personal", "folder"),
      () => tree.remove("sync", "folder"),
      () => tree.update("sync", { title: "renamed" }),
      () => tree.move("sync", "personal", 0),
      () => tree.children("personal"),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toBeInstanceOf(OutsideRootError);
    expect(calls).toEqual([]);
  });

  it("allows writes inside the folder", async () => {
    const { api, nodes } = fakeBookmarks();
    const tree = new BrowserLocalTree("sync", api);
    await tree.read();
    const folder = await tree.createFolder("sync", "New");
    const bookmark = await tree.createBookmark(folder, "Hi", "https://example.com/hi");
    await tree.update(bookmark, { title: "Hello" });
    await tree.move(bookmark, "inside", 0);
    await tree.remove(folder, "folder");
    expect(nodes.get(bookmark)?.title).toBe("Hello");
    expect(nodes.get("inside")?.children[0]).toBe(bookmark);
  });

  it("moves within a folder to the index asked for", async () => {
    const { api, nodes } = fakeBookmarks();
    const tree = new BrowserLocalTree("sync", api);
    await tree.read();
    await tree.move("b1", "inside", 2);
    expect(nodes.get("inside")?.children).toEqual(["b2", "b3", "b1"]);
    await tree.move("b1", "inside", 0);
    expect(nodes.get("inside")?.children).toEqual(["b1", "b2", "b3"]);
    await tree.move("b3", "inside", 1);
    expect(nodes.get("inside")?.children).toEqual(["b1", "b3", "b2"]);
  });

  it("deletes a folder only when it is empty", async () => {
    const { api } = fakeBookmarks();
    const tree = new BrowserLocalTree("sync", api);
    await tree.read();
    await expect(tree.remove("inside", "folder")).rejects.toThrow(/empty/);
  });

  it("notices that an item was moved out of the folder since the last read", async () => {
    const { api, nodes } = fakeBookmarks();
    const tree = new BrowserLocalTree("sync", api);
    await tree.read();
    // The user drags a bookmark into the personal folder after the read.
    const b1 = nodes.get("b1")!;
    nodes.get("inside")!.children.splice(0, 1);
    nodes.get("personal")!.children.push("b1");
    b1.parentId = "personal";
    await expect(tree.update("b1", { title: "x" })).rejects.toBeInstanceOf(OutsideRootError);
    await expect(tree.remove("b1", "bookmark")).rejects.toBeInstanceOf(OutsideRootError);
  });
});
