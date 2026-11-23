import { describe, expect, it } from "vitest";
import { rootChoices, rootProblem, type TreeNode } from "./rootPicker";

const tree: TreeNode[] = [
  {
    id: "0",
    title: "",
    children: [
      {
        id: "1",
        parentId: "0",
        title: "Bookmarks bar",
        children: [
          { id: "b1", parentId: "1", title: "Go", url: "https://go.dev/" },
          {
            id: "reading",
            parentId: "1",
            title: "Reading",
            children: [
              { id: "b2", parentId: "reading", title: "A", url: "https://a.example/" },
              { id: "sep", parentId: "reading", title: "", type: "separator" },
              { id: "deep", parentId: "reading", title: "Deep", children: [] },
            ],
          },
        ],
      },
      {
        id: "2",
        parentId: "0",
        title: "Other bookmarks",
        children: [{ id: "sync", parentId: "2", title: "AstralSync", children: [{ id: "inner", parentId: "sync", title: "Inbox", children: [] }] }],
      },
    ],
  },
];

describe("rootChoices", () => {
  const choices = rootChoices(tree, "sync");
  const byId = Object.fromEntries(choices.map((choice) => [choice.id, choice]));

  it("never offers the browser's top-level node", () => {
    expect(choices.map((choice) => choice.id)).not.toContain("0");
  });

  it("lists folders only, with paths", () => {
    expect(choices.map((choice) => choice.path)).toEqual([
      "Bookmarks bar",
      "Bookmarks bar / Reading",
      "Bookmarks bar / Reading / Deep",
      "Other bookmarks",
      "Other bookmarks / AstralSync",
      "Other bookmarks / AstralSync / Inbox",
    ]);
  });

  it("counts what is inside, ignoring separators", () => {
    expect(byId.reading).toMatchObject({ bookmarks: 1, folders: 1 });
    expect(byId["1"]).toMatchObject({ bookmarks: 2, folders: 2 });
  });

  it("warns about the browser's own folders and about containing the current one", () => {
    expect(byId["1"]?.warnings).toEqual(["browser-folder"]);
    expect(byId["2"]?.warnings).toEqual(["browser-folder", "contains-current"]);
    expect(byId.reading?.warnings).toEqual([]);
    expect(byId.inner?.warnings).toEqual(["inside-current"]);
    expect(byId.sync?.current).toBe(true);
  });
});

describe("rootProblem", () => {
  it("refuses the top-level node, bookmarks and missing folders", () => {
    expect(rootProblem(tree[0])).toMatch(/top-level/);
    expect(rootProblem({ id: "b1", parentId: "1", title: "Go", url: "https://go.dev/" })).toMatch(/folder/);
    expect(rootProblem(undefined)).toMatch(/no longer exists/);
  });

  it("accepts an ordinary folder and a browser folder", () => {
    expect(rootProblem({ id: "reading", parentId: "1", title: "Reading", children: [] })).toBeNull();
    expect(rootProblem({ id: "1", parentId: "0", title: "Bookmarks bar", children: [] })).toBeNull();
  });
});
