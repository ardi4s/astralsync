import { describe, expect, it } from "vitest";
import {
  MAX_FOLDER_DEPTH,
  flattenFolders,
  folderPath,
  foldersWithBookmarks,
  foldersWithContent,
  parentChoices,
  subtreeHeight,
  subtreeIds,
} from "./folderTree";
import type { Folder } from "./types";

function folder(id: string, name: string, parentId: string | null, position = 0, systemKind: Folder["systemKind"] = "custom"): Folder {
  return { id, name, parentId, systemKind, position, version: 1, count: 0 };
}

const sample: Folder[] = [
  folder("stash", "Stash", null, 2, "stash"),
  folder("bar", "Bookmarks bar", null, 0, "bar"),
  folder("reading", "Reading", null, 5),
  folder("go", "Go", "reading", 1),
  folder("rust", "Rust", "reading", 0),
  folder("deep", "Deep", "go", 0),
];

describe("flattenFolders", () => {
  it("orders depth-first by position then name", () => {
    expect(flattenFolders(sample).map((r) => r.path)).toEqual([
      "Bookmarks bar",
      "Stash",
      "Reading",
      "Reading / Rust",
      "Reading / Go",
      "Reading / Go / Deep",
    ]);
  });

  it("reports depth", () => {
    const depths = Object.fromEntries(flattenFolders(sample).map((r) => [r.folder.id, r.depth]));
    expect(depths).toMatchObject({ reading: 0, go: 1, deep: 2 });
  });

  it("shows a folder with a missing parent at the top level", () => {
    const rows = flattenFolders([folder("lost", "Lost", "gone")]);
    expect(rows).toHaveLength(1);
    expect(rows[0].depth).toBe(0);
  });

  it("does not loop on a cycle in bad data", () => {
    const rows = flattenFolders([folder("a", "A", "b"), folder("b", "B", "a")]);
    expect(rows.length).toBeLessThanOrEqual(2);
  });
});

describe("subtree helpers", () => {
  it("collects a subtree", () => {
    expect([...subtreeIds(sample, "reading")].sort()).toEqual(["deep", "go", "reading", "rust"]);
  });

  it("measures height", () => {
    expect(subtreeHeight(sample, "reading")).toBe(3);
    expect(subtreeHeight(sample, "deep")).toBe(1);
  });

  it("builds a path", () => {
    expect(folderPath(sample, "deep")).toBe("Reading / Go / Deep");
    expect(folderPath(sample, "nope")).toBe("");
  });
});

describe("parentChoices", () => {
  it("offers the top level and blocks self and descendants", () => {
    const choices = parentChoices(sample, "reading");
    expect(choices[0]).toEqual({ id: "", label: "Top level", disabled: false });
    const disabled = choices.filter((c) => c.disabled).map((c) => c.id).sort();
    expect(disabled).toEqual(["deep", "go", "reading", "rust"]);
  });

  it("blocks parents that would exceed the depth limit", () => {
    const chain: Folder[] = [];
    for (let i = 1; i <= MAX_FOLDER_DEPTH; i++) {
      chain.push(folder(`l${i}`, `L${i}`, i === 1 ? null : `l${i - 1}`));
    }
    const mover = [folder("m1", "M1", null), folder("m2", "M2", "m1")];
    const choices = parentChoices([...chain, ...mover], "m1");
    expect(choices.find((c) => c.id === "l7")?.disabled).toBe(true); // 7 + height 2 > 8
    expect(choices.find((c) => c.id === "l6")?.disabled).toBe(false);
  });

  it("allows every folder as a parent for a new folder", () => {
    const choices = parentChoices(sample, null);
    expect(choices.filter((c) => c.disabled)).toHaveLength(0);
  });
});

describe("hiding empty folders", () => {
  const counted = sample.map((f) => ({ ...f, count: f.id === "deep" ? 3 : 0 }));
  const ids = (folders: Folder[]) => folders.map((f) => f.id).sort();

  it("pills keep folders with bookmarks, the Stash and the viewed folder", () => {
    expect(ids(foldersWithBookmarks(counted))).toEqual(["deep", "stash"]);
    expect(ids(foldersWithBookmarks(counted, "rust"))).toEqual(["deep", "rust", "stash"]);
  });

  it("the phone tree keeps a folder that only has content below it", () => {
    expect(ids(foldersWithContent(counted))).toEqual(["deep", "go", "reading", "stash"]);
  });
});
