import { describe, expect, it } from "vitest";
import {
  MAX_DEPTH,
  buildTree,
  capTree,
  countFolders,
  flatten,
  folderNameProblem,
  pathOf,
  type VaultFolder,
} from "./folderTree";

let seq = 0;
function folder(name: string, parentId: string | null = null, position = 0): VaultFolder {
  seq += 1;
  return { id: `f${seq}`, name, parentId, systemKind: "", position, count: 0 };
}

describe("buildTree", () => {
  it("nests folders and orders siblings by position, then name", () => {
    const a = folder("Reading", null, 1);
    const b = folder("Inbox", null, 0);
    const c = folder("Go", a.id, 0);
    const d = folder("Rust", a.id, 0);
    const tree = buildTree([d, a, c, b]);
    expect(tree.map((node) => node.name)).toEqual(["Inbox", "Reading"]);
    expect(tree[1]!.children.map((node) => node.name)).toEqual(["Go", "Rust"]);
    expect(tree[1]!.children[0]!.depth).toBe(1);
  });

  it("puts a folder with a missing parent at the top level", () => {
    const orphan = folder("Orphan", "does-not-exist");
    expect(buildTree([orphan]).map((node) => node.name)).toEqual(["Orphan"]);
  });

  it("does not loop on a cycle or a self-parent", () => {
    const a = folder("A");
    const b = folder("B", a.id);
    a.parentId = b.id;
    const self = folder("Self");
    self.parentId = self.id;
    const tree = buildTree([a, b, self]);
    expect(countFolders(tree)).toBe(1); // the cycle has no root, so it is not shown; Self is
    expect(tree[0]!.name).toBe("Self");
  });

  it("handles the deepest nesting the vault allows", () => {
    let parent: string | null = null;
    const list: VaultFolder[] = [];
    for (let level = 0; level < MAX_DEPTH; level += 1) {
      const next = folder(`L${level}`, parent);
      list.push(next);
      parent = next.id;
    }
    const nodes = flatten(buildTree(list));
    expect(nodes).toHaveLength(MAX_DEPTH);
    expect(nodes[MAX_DEPTH - 1]!.depth).toBe(MAX_DEPTH - 1);
  });
});

describe("capTree", () => {
  function wide(rootCount: number, childrenEach: number): VaultFolder[] {
    const out: VaultFolder[] = [];
    for (let r = 0; r < rootCount; r += 1) {
      const root = folder(`R${r}`, null, r);
      out.push(root);
      for (let c = 0; c < childrenEach; c += 1) out.push(folder(`R${r}C${c}`, root.id, c));
    }
    return out;
  }

  it("keeps everything under the limit", () => {
    const tree = buildTree(wide(3, 3));
    expect(capTree(tree, 150)).toEqual({ nodes: tree, hidden: 0 });
  });

  it("keeps shallow folders first and reports what was left out", () => {
    const tree = buildTree(wide(10, 20)); // 10 roots + 200 children
    const capped = capTree(tree, 150);
    expect(countFolders(capped.nodes)).toBe(150);
    expect(capped.hidden).toBe(60);
    expect(capped.nodes).toHaveLength(10); // every top-level folder survives
  });

  it("never keeps a folder without its parent", () => {
    const capped = capTree(buildTree(wide(10, 20)), 37);
    const ids = new Set(flatten(capped.nodes).map((node) => node.id));
    for (const node of flatten(capped.nodes)) {
      if (node.depth > 0) {
        const parent = flatten(capped.nodes).find((other) => other.children.some((child) => child.id === node.id));
        expect(parent && ids.has(parent.id)).toBe(true);
      }
    }
  });

  it("caps a 400 folder vault at 150 with 250 hidden", () => {
    const capped = capTree(buildTree(wide(20, 19)), 150); // 20 + 380
    expect(countFolders(capped.nodes)).toBe(150);
    expect(capped.hidden).toBe(250);
  });
});

describe("pathOf and folderNameProblem", () => {
  const reading = folder("Reading");
  const go = folder("Go", reading.id);
  const all = [reading, go];

  it("joins the names from the top", () => {
    expect(pathOf(all, go.id)).toBe("Reading / Go");
    expect(pathOf(all, "nope")).toBe("");
  });

  it("rejects an empty name, a duplicate sibling, and nesting that is too deep", () => {
    const tree = buildTree(all);
    expect(folderNameProblem("  ", null, [])).toMatch(/name/);
    expect(folderNameProblem("go", tree[0]!, [go])).toMatch(/already exists/);
    expect(folderNameProblem("Rust", tree[0]!, [go])).toBeNull();
    expect(folderNameProblem("x".repeat(201), null, [])).toMatch(/shorter/);
    const deep = { ...tree[0]!, depth: MAX_DEPTH - 1 };
    expect(folderNameProblem("Too deep", deep, [])).toMatch(/8 levels/);
    const ok = { ...tree[0]!, depth: MAX_DEPTH - 2 };
    expect(folderNameProblem("Fits", ok, [])).toBeNull();
  });
});
