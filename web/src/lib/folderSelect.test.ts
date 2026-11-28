import { describe, expect, it } from "vitest";
import { filterFolderOptions, folderOptions } from "./folderSelect";
import type { Folder } from "./types";

const f = (id: string, name: string, parentId: string | null, position: number, systemKind: Folder["systemKind"] = "custom"): Folder => ({
  id, name, parentId, systemKind, position, version: 1, count: 0,
});

const folders = [
  f("stash", "Stash", null, 0, "stash"),
  f("imp", "Imported", null, 1),
  f("sap", "SAP", "imp", 0),
  f("ip", "SAP IP", "sap", 0),
  f("bar", "Bookmarks bar", null, 2, "bar"),
];

describe("folderOptions", () => {
  it("lists a default choice first and leaves Stash out of the tree, because it is the default", () => {
    const options = folderOptions(folders, "Stash");
    expect(options.map((o) => [o.id, o.name, o.depth])).toEqual([
      ["", "Stash", 0],
      ["imp", "Imported", 0],
      ["sap", "SAP", 1],
      ["ip", "SAP IP", 2],
      ["bar", "Bookmarks bar", 0],
    ]);
  });

  it("keeps Stash as a normal row when there is no default choice", () => {
    expect(folderOptions(folders).map((o) => o.id)).toEqual(["stash", "imp", "sap", "ip", "bar"]);
  });

  it("gives each row its path and the path above it", () => {
    const ip = folderOptions(folders, "Stash").find((o) => o.id === "ip");
    expect(ip).toMatchObject({ path: "Imported / SAP / SAP IP", parent: "Imported / SAP" });
    expect(folderOptions(folders, "Stash").find((o) => o.id === "imp")?.parent).toBe("");
  });

  it("is just the default choice while the folders have not loaded", () => {
    expect(folderOptions([], "Stash").map((o) => o.id)).toEqual([""]);
  });
});

describe("filterFolderOptions", () => {
  const options = folderOptions(folders, "Stash");

  it("keeps the tree for an empty query", () => {
    expect(filterFolderOptions(options, "  ")).toBe(options);
  });

  it("matches every word anywhere in the path, without case", () => {
    expect(filterFolderOptions(options, "sap ip").map((o) => o.id)).toEqual(["ip"]);
    expect(filterFolderOptions(options, "IMPORTED").map((o) => o.id)).toEqual(["imp", "sap", "ip"]);
    expect(filterFolderOptions(options, "nothing")).toEqual([]);
  });
});
