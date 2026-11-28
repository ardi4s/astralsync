// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../lib/toast";
import { installMatchMediaMatching } from "../test-utils/matchMedia";
import type { Bookmark } from "../lib/types";

const bookmark: Bookmark = {
  id: "b1",
  title: "MDN: Web Share Target API",
  url: "https://developer.mozilla.org/en-US/docs/Web/Manifest/share_target",
  description: "The share_target member of the web app manifest.",
  siteName: "Mozilla",
  faviconUrl: "",
  coverUrl: "",
  folderId: "f1",
  folderName: "Dev",
  tags: [{ name: "web", source: "manual" }],
  createdAt: "2026-11-24T10:00:00Z",
  updatedAt: "2026-11-24T10:00:00Z",
  version: 1,
  deviceId: "",
  deviceName: "",
};

vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  getBookmark: vi.fn(async () => ({ bookmark })),
}));

import { BookmarkDetailPage } from "./BookmarkDetailPage";

beforeAll(installMatchMediaMatching);
afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
      <MemoryRouter initialEntries={["/bookmarks/b1"]}>
        <Routes>
          <Route path="/bookmarks/:id" element={<BookmarkDetailPage />} />
          <Route path="/bookmarks" element={<p>Library</p>} />
        </Routes>
      </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("BookmarkDetailPage (phone)", () => {
  it("shows the title, address, folder, tags and description", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: bookmark.title })).toBeTruthy();
    expect(screen.getByRole("link", { name: /developer\.mozilla\.org\/en-US/ }).getAttribute("href")).toBe(bookmark.url);
    expect(screen.getByRole("link", { name: "Dev" }).getAttribute("href")).toBe("/bookmarks?folder=f1");
    expect(screen.getByText("web")).toBeTruthy();
    expect(screen.getByText(bookmark.description)).toBeTruthy();
  });

  it("offers Open, Edit and Delete, and Delete asks first", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByRole("link", { name: "Open" }).getAttribute("href")).toBe(bookmark.url);
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    screen.getByRole("button", { name: "Delete" }).click();
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Delete this bookmark?" })).toBeTruthy());
  });
});
