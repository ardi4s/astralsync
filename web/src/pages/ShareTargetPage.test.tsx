// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../lib/toast";
import { installMatchMedia } from "../test-utils/matchMedia";

type Input = { url: string; title?: string; folderId?: string; tags?: Array<{ name: string }> };
const createBookmark = vi.fn(async (input: Input) => ({
  bookmark: {
    id: "b1",
    url: input.url,
    title: input.title ?? "",
    folderId: input.folderId ?? "stash",
    folderName: input.folderId ? "Reading" : "Stash",
    tags: (input.tags ?? []).map((tag) => ({ name: tag.name, source: "manual" })),
  },
  created: true,
}));
const auth = { me: { owner: { id: "o" }, csrfToken: "t" } as { owner: { id: string }; csrfToken: string } | null, loading: false };

vi.mock("../lib/auth", () => ({ useAuth: () => auth }));
vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  getTags: vi.fn(async () => ({ tags: [{ name: "reading", count: 4 }] })),
  getFolders: vi.fn(async () => ({
    folders: [
      { id: "stash", name: "Stash", parentId: null, systemKind: "stash", position: 0, version: 1, count: 1 },
      { id: "reading", name: "Reading", parentId: null, systemKind: "custom", position: 1, version: 1, count: 0 },
    ],
  })),
  createBookmark: (input: Input) => createBookmark(input),
}));

import { ShareTargetPage } from "./ShareTargetPage";

beforeAll(installMatchMedia);
const close = vi.spyOn(window, "close").mockImplementation(() => undefined);

afterEach(() => {
  cleanup();
  close.mockClear();
  createBookmark.mockClear();
  auth.me = { owner: { id: "o" }, csrfToken: "t" };
});

function LibraryProbe() {
  const location = useLocation();
  return <p>Library {location.search}</p>;
}

function renderShare(query = "url=https%3A%2F%2Fexample.com%2Fa&title=Example") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/share-target?${query}`]}>
          <Routes>
            <Route path="/share-target" element={<ShareTargetPage />} />
            <Route path="/" element={<p>Dashboard</p>} />
            <Route path="/bookmarks" element={<LibraryProbe />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("ShareTargetPage review", () => {
  it("shows the shared link for review and saves nothing until Save is pressed", async () => {
    renderShare();
    expect(await screen.findByText("Review before saving")).toBeTruthy();
    expect(screen.getByText("https://example.com/a")).toBeTruthy();
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Example");
    expect(screen.getByLabelText("Folder").textContent).toContain("Stash");
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();

    // Waiting does not save it, and it does not redirect.
    await new Promise((resolve) => setTimeout(resolve, 2200));
    expect(createBookmark).not.toHaveBeenCalled();
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("saves the edited title, the chosen folder and the tags in one request", async () => {
    renderShare();
    await screen.findByText("Review before saving");
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "My title" } });
    fireEvent.click(screen.getByLabelText("Folder"));
    fireEvent.click(await screen.findByRole("option", { name: "Reading" }));
    // A tag still typed in the field is saved too.
    fireEvent.change(screen.getByLabelText(/Tags/), { target: { value: "Design, to read" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Saved to Reading")).toBeTruthy();
    expect(createBookmark).toHaveBeenCalledTimes(1);
    expect(createBookmark.mock.calls[0]?.[0]).toEqual({
      url: "https://example.com/a",
      title: "My title",
      folderId: "reading",
      tags: [
        { name: "design", source: "manual" },
        { name: "to-read", source: "manual" },
      ],
    });
    expect(screen.getByText("My title")).toBeTruthy();
    // Save shows the result, then closes the window the share opened (no redirect).
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("saves to Stash with no tags when nothing is changed", async () => {
    renderShare();
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved to Stash")).toBeTruthy();
    expect(createBookmark.mock.calls[0]?.[0]).toEqual({ url: "https://example.com/a", title: "Example", folderId: undefined, tags: undefined });
  });

  it("says when the link was already saved", async () => {
    createBookmark.mockResolvedValueOnce({
      bookmark: { id: "b1", url: "https://example.com/a", title: "Example", folderId: "stash", folderName: "Stash", tags: [] },
      created: false,
    });
    renderShare();
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByText("Already in your vault")).toBeTruthy();
  });

  it("Save and open saves, then opens the bookmark's folder in the Library", async () => {
    renderShare();
    await screen.findByText("Review before saving");
    fireEvent.click(screen.getByLabelText("Folder"));
    fireEvent.click(await screen.findByRole("option", { name: "Reading" }));
    fireEvent.click(screen.getByRole("button", { name: "Save and open" }));
    expect(await screen.findByText("Library ?folder=reading")).toBeTruthy();
    expect(createBookmark).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it("Cancel leaves without saving", async () => {
    renderShare();
    fireEvent.click(await screen.findByRole("link", { name: "Cancel" }));
    expect(await screen.findByText("Dashboard")).toBeTruthy();
    expect(createBookmark).not.toHaveBeenCalled();
  });

  it("keeps the form and offers Try again when the save fails", async () => {
    createBookmark.mockRejectedValueOnce(new Error("The server said no."));
    renderShare();
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Keep me" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/./);
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Keep me");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Saved to Stash")).toBeTruthy();
    expect(createBookmark).toHaveBeenCalledTimes(2);
  });

  it("asks to sign in first and keeps the link, without saving", async () => {
    auth.me = null;
    renderShare();
    expect(await screen.findByText("Sign in required")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Sign in/ });
    expect(link.getAttribute("href")).toContain(encodeURIComponent("url=https%3A%2F%2Fexample.com%2Fa"));
    expect(createBookmark).not.toHaveBeenCalled();
  });

  it("offers a manual add when the share has no link", async () => {
    renderShare("text=just%20words");
    expect(await screen.findByText("No valid link found")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: /Add manually/ })).toBeTruthy());
  });
});
