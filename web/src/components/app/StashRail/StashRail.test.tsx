// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import type { Bookmark } from "../../../lib/types";
import { StashRail } from "./StashRail";

beforeAll(installMatchMedia);
afterEach(cleanup);

const bookmark = (over: Partial<Bookmark>): Bookmark => ({
  id: "b1",
  title: "MDN: Web Share Target API",
  url: "https://developer.mozilla.org/en-US/docs/Web/Manifest/share_target",
  description: "",
  siteName: "Mozilla",
  faviconUrl: "",
  coverUrl: "",
  folderId: "stash",
  folderName: "Stash",
  tags: [],
  createdAt: "2026-11-24T10:00:00Z",
  updatedAt: "2026-11-24T10:00:00Z",
  version: 1,
  deviceId: "",
  deviceName: "",
  ...over,
});

describe("StashRail", () => {
  it("lists each save with its title and host, as a link that opens it", () => {
    render(<StashRail bookmarks={[bookmark({}), bookmark({ id: "b2", title: "WXT", url: "https://wxt.dev/" })]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    const link = screen.getByRole("link", { name: /MDN: Web Share Target API/ });
    expect(link.getAttribute("href")).toContain("developer.mozilla.org");
    expect(screen.getByText("developer.mozilla.org")).toBeTruthy();
  });

  it("shows the first letter of the site when there is no cover", () => {
    render(<StashRail bookmarks={[bookmark({ coverUrl: "" })]} />);
    expect(screen.getByText("D")).toBeTruthy();
  });

  it("uses the cover image when there is one", () => {
    const { container } = render(<StashRail bookmarks={[bookmark({ coverUrl: "/cover.jpg" })]} />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/cover.jpg");
  });

  it("is one quiet line when the Stash is empty", () => {
    render(<StashRail bookmarks={[]} />);
    expect(screen.getByText(/Nothing to sort/)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
