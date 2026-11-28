import { describe, expect, it } from "vitest";
import { applyMenu, buildMenu, menuTitle, parseMenuId, ROOT_ID, type MenuSpec } from "./menu";
import type { VaultFolder } from "./folderTree";

let n = 0;
const f = (name: string, parentId: string | null = null, position = 0): VaultFolder => ({
  id: `id${(n += 1)}`,
  name,
  parentId,
  systemKind: "",
  position,
  count: 0,
});

const titles = (specs: MenuSpec[]) => specs.filter((s) => s.title).map((s) => s.title);

describe("buildMenu", () => {
  it("offers one root item for the page and link contexts", () => {
    const specs = buildMenu([f("Stash")], { paired: true });
    expect(specs[0]).toEqual({ id: ROOT_ID, title: "Save to AstralSync", contexts: ["page", "link"] });
    expect(specs.filter((s) => !s.parentId)).toHaveLength(1);
  });

  it("makes a leaf folder one item and a parent folder a submenu with Save here", () => {
    const reading = f("Reading");
    const go = f("Go", reading.id);
    const stash = f("Stash", null, -1);
    const specs = buildMenu([reading, go, stash], { paired: true });
    const ids = specs.map((s) => s.id);
    expect(ids).toContain(`save:${stash.id}`);
    expect(ids).toContain(`dir:${reading.id}`);
    const save = specs.find((s) => s.id === `save:${reading.id}`);
    expect(save).toMatchObject({ parentId: `dir:${reading.id}`, title: "Save here" });
    expect(specs.find((s) => s.id === `save:${go.id}`)?.parentId).toBe(`dir:${reading.id}`);
  });

  it("lists parents before their children, so create never sees an unknown parent", () => {
    const a = f("A");
    const b = f("B", a.id);
    const c = f("C", b.id);
    const specs = buildMenu([c, b, a], { paired: true });
    const seen = new Set<string>();
    for (const spec of specs) {
      if (spec.parentId) expect(seen.has(spec.parentId)).toBe(true);
      seen.add(spec.id);
    }
  });

  it("uses unique ids", () => {
    const a = f("A");
    const specs = buildMenu([a, f("B", a.id), f("C", a.id)], { paired: true, saveAllTabs: true });
    const ids = specs.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("always ends with New folder, and offers More folders only past the limit", () => {
    const few = buildMenu([f("A"), f("B")], { paired: true });
    expect(titles(few)).toContain("New folder…");
    expect(few.some((s) => s.id === "more-folders")).toBe(false);

    const many = Array.from({ length: 12 }, (_, i) => f(`F${i}`, null, i));
    const capped = buildMenu(many, { paired: true, limit: 10 });
    expect(capped.find((s) => s.id === "more-folders")?.title).toBe("More folders… (2)");
    expect(capped.filter((s) => s.id.startsWith("save:"))).toHaveLength(10);
  });

  it("falls back to Stash before the folder list has arrived", () => {
    const specs = buildMenu([], { paired: true });
    expect(specs.find((s) => s.id === "save:")?.title).toBe("Stash");
    expect(parseMenuId("save:")).toEqual({ kind: "save", folderId: "" });
  });

  it("asks to pair when the browser is not paired", () => {
    const specs = buildMenu([f("Stash")], { paired: false });
    expect(titles(specs)).toEqual(["Save to AstralSync", "Pair this browser first…"]);
  });

  it("adds Save all tabs only when asked", () => {
    expect(buildMenu([], { paired: true }).some((s) => s.id === "save-all-tabs")).toBe(false);
    expect(buildMenu([], { paired: true, saveAllTabs: true }).some((s) => s.id === "save-all-tabs")).toBe(true);
  });

  it("handles the nesting depth the vault allows", () => {
    let parent: string | null = null;
    const list: VaultFolder[] = [];
    for (let i = 0; i < 8; i += 1) {
      const next = f(`L${i}`, parent);
      list.push(next);
      parent = next.id;
    }
    const specs = buildMenu(list, { paired: true });
    expect(specs.filter((s) => s.id.startsWith("save:"))).toHaveLength(8);
  });
});

describe("menuTitle and parseMenuId", () => {
  it("doubles ampersands for Firefox only, and shortens long names", () => {
    expect(menuTitle("Tom & Jerry", false)).toBe("Tom & Jerry");
    expect(menuTitle("Tom & Jerry", true)).toBe("Tom && Jerry");
    expect(menuTitle("x".repeat(100), false)).toHaveLength(60);
    expect(menuTitle("   ", false)).toBe("Untitled");
  });

  it("maps ids to actions", () => {
    expect(parseMenuId("save:abc")).toEqual({ kind: "save", folderId: "abc" });
    expect(parseMenuId("new-folder")).toEqual({ kind: "new-folder" });
    expect(parseMenuId("more-folders")).toEqual({ kind: "more-folders" });
    expect(parseMenuId("save-all-tabs")).toEqual({ kind: "save-all-tabs" });
    expect(parseMenuId("dir:abc")).toBeNull();
    expect(parseMenuId(ROOT_ID)).toBeNull();
  });
});

describe("applyMenu", () => {
  it("removes everything first, then creates in order, and never interleaves two rebuilds", async () => {
    const log: string[] = [];
    const api = {
      removeAll: async () => {
        log.push("removeAll");
        await new Promise((resolve) => setTimeout(resolve, 5));
      },
      create: (spec: Record<string, unknown>) => {
        log.push(`create:${String(spec.id)}`);
      },
    };
    const a: MenuSpec[] = [{ id: "a1", contexts: ["page"] }, { id: "a2", contexts: ["page"] }];
    const b: MenuSpec[] = [{ id: "b1", contexts: ["page"] }];
    await Promise.all([applyMenu(api, a), applyMenu(api, b)]);
    expect(log).toEqual(["removeAll", "create:a1", "create:a2", "removeAll", "create:b1"]);
  });

  it("keeps working after a failed rebuild", async () => {
    let fail = true;
    const created: string[] = [];
    const api = {
      removeAll: async () => {
        if (fail) throw new Error("boom");
      },
      create: (spec: Record<string, unknown>) => {
        created.push(String(spec.id));
      },
    };
    await applyMenu(api, [{ id: "x", contexts: ["page"] }]).catch(() => undefined);
    fail = false;
    await applyMenu(api, [{ id: "y", contexts: ["page"] }]);
    expect(created).toEqual(["y"]);
  });
});
