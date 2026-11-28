// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../lib/toast";
import { installMatchMedia } from "../test-utils/matchMedia";

type Input = { url: string; title?: string; tags?: Array<{ name: string }> };
const saved: { tags: Array<{ name: string; source: string }> } = { tags: [] };
const createBookmark = vi.fn(async (input: Input) => {
  for (const tag of input.tags ?? []) saved.tags.push({ name: tag.name, source: "manual" });
  return { bookmark: { id: "b1", url: input.url, title: input.title ?? "", tags: [...saved.tags] }, created: !input.tags };
});

vi.mock("../lib/auth", () => ({
  useAuth: () => ({ me: { owner: { id: "o" }, csrfToken: "t" }, loading: false }),
}));
vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  getTags: vi.fn(async () => ({ tags: [{ name: "reading", count: 4 }] })),
  getFolders: vi.fn(async () => ({ folders: [] })),
  createBookmark: (input: Input) => createBookmark(input),
}));

import { ShareTargetPage } from "./ShareTargetPage";

beforeAll(installMatchMedia);
afterEach(() => {
  cleanup();
  createBookmark.mockClear();
  saved.tags = [];
  vi.useRealTimers();
});

function renderShare() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={["/share-target?url=https%3A%2F%2Fexample.com%2Fa&title=Example"]}>
          <Routes>
            <Route path="/share-target" element={<ShareTargetPage />} />
            <Route path="/" element={<p>Dashboard</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("ShareTargetPage tags", () => {
  it("saves the link at once, then adds the typed tags to it and holds the redirect meanwhile", async () => {
    renderShare();
    expect(await screen.findByText("Saved to Inbox")).toBeTruthy();
    expect(createBookmark).toHaveBeenCalledTimes(1);
    expect(createBookmark.mock.calls[0]?.[0]).not.toHaveProperty("tags");

    const field = screen.getByLabelText("Tags");
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: "Design, to read" } });
    // Waiting past the 1.8s redirect: the page stays because the owner touched the field.
    await act(() => new Promise((resolve) => setTimeout(resolve, 2000)));
    expect(screen.queryByText("Dashboard")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Add tags" }));
    await waitFor(() => expect(createBookmark).toHaveBeenCalledTimes(2));
    expect(createBookmark.mock.calls[1]?.[0]).toMatchObject({
      url: "https://example.com/a",
      tags: [
        { name: "design", source: "manual" },
        { name: "to-read", source: "manual" },
      ],
    });
    expect(await screen.findByText("Tags added. Redirecting to your dashboard…")).toBeTruthy();
    // The chips leave the field (with their exit animation) and the saved tag list shows them.
    await waitFor(() => expect(screen.getAllByText("design")).toHaveLength(1));
    expect(await screen.findByText("Dashboard", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("redirects as before when nobody touches the tags", async () => {
    renderShare();
    expect(await screen.findByText("Saved to Inbox")).toBeTruthy();
    expect(await screen.findByText("Dashboard", {}, { timeout: 3000 })).toBeTruthy();
    expect(createBookmark).toHaveBeenCalledTimes(1);
  });
});
