// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import type { Folder } from "../../../lib/types";
import { FolderTiles, homeFolders } from "./FolderTiles";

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

describe("homeFolders", () => {
  it("leaves out the Stash and nested folders, keeps the saved order, and caps the count", () => {
    const list = homeFolders([
      folder({ id: "stash", name: "Stash", systemKind: "stash", position: 0 }),
      folder({ id: "c", name: "C", position: 3 }),
      folder({ id: "a", name: "A", position: 1 }),
      folder({ id: "nested", name: "Nested", parentId: "a", position: 2 }),
      folder({ id: "b", name: "B", position: 2 }),
    ]);
    expect(list.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(homeFolders(Array.from({ length: 9 }, (_, i) => folder({ id: `f${i}`, position: i })), 4)).toHaveLength(4);
  });
});

describe("FolderTiles", () => {
  it("links each folder to the library filtered by it, with its item count", () => {
    render(
      <MemoryRouter>
        <FolderTiles folders={[folder({ id: "f1", name: "Dev", count: 24 }), folder({ id: "f2", name: "Tools", count: 1 })]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /Dev/ }).getAttribute("href")).toBe("/bookmarks?folder=f1");
    expect(screen.getByText("24 items")).toBeTruthy();
    expect(screen.getByText("1 item")).toBeTruthy();
  });
});
