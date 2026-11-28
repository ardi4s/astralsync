// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import type { Folder } from "../../../lib/types";
import { childFolders, FolderRows } from "./FolderRows";

beforeAll(installMatchMedia);
afterEach(cleanup);

const folder = (over: Partial<Folder>): Folder => ({
  id: "f1",
  name: "Dev",
  parentId: null,
  systemKind: "custom",
  position: 1,
  version: 1,
  count: 24,
  ...over,
});

describe("childFolders", () => {
  const all = [
    folder({ id: "b", name: "B", position: 2 }),
    folder({ id: "stash", name: "Stash", systemKind: "stash", position: 5 }),
    folder({ id: "a", name: "A", position: 1 }),
    folder({ id: "kid", name: "Kid", parentId: "a", position: 1 }),
  ];

  it("keeps the Stash first and the rest in the saved order", () => {
    expect(childFolders(all, null).map((f) => f.id)).toEqual(["stash", "a", "b"]);
  });

  it("returns only the folders directly inside the parent", () => {
    expect(childFolders(all, "a").map((f) => f.id)).toEqual(["kid"]);
    expect(childFolders(all, "b")).toEqual([]);
  });
});

describe("FolderRows", () => {
  function renderRows(folders: Folder[], allCount?: number) {
    return render(
      <MemoryRouter>
        <FolderRows folders={folders} allCount={allCount} />
      </MemoryRouter>,
    );
  }

  it("links each folder to its list and says how many items it holds", () => {
    renderRows([folder({ id: "x y", name: "Dev", count: 1 }), folder({ id: "z", name: "Design", count: 18 })]);
    expect(screen.getByRole("link", { name: /Dev/ }).getAttribute("href")).toBe("/bookmarks?folder=x%20y");
    expect(screen.getByText("1 item")).toBeTruthy();
    expect(screen.getByText("18 items")).toBeTruthy();
  });

  it("shows a yellow count on the Stash and says what it is for", () => {
    renderRows([folder({ id: "i", name: "Stash", systemKind: "stash", count: 3 })]);
    expect(screen.getByLabelText("3 to sort")).toBeTruthy();
    expect(screen.getByText("Newest saves land here")).toBeTruthy();
  });

  it("adds an All bookmarks row only when asked", () => {
    const { unmount } = renderRows([folder({})]);
    expect(screen.queryByText("All bookmarks")).toBeNull();
    unmount();
    renderRows([folder({})], 10);
    expect(screen.getByRole("link", { name: /All bookmarks/ }).getAttribute("href")).toBe("/bookmarks?all=1");
  });
});
