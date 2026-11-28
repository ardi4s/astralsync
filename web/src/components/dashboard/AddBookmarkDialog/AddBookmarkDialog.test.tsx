// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../../lib/toast";
import { installMatchMedia } from "../../../test-utils/matchMedia";

const createBookmark = vi.fn(async (input: { url: string }) => ({
  bookmark: { id: "b1", url: input.url },
  created: true,
}));

vi.mock("../../../lib/api", async (original) => ({
  ...(await original<typeof import("../../../lib/api")>()),
  getFolders: vi.fn(async () => ({ folders: [] })),
  getTags: vi.fn(async () => ({ tags: [{ name: "design", count: 3 }, { name: "reading", count: 1 }] })),
  createBookmark: (input: { url: string }) => createBookmark(input),
}));

import { AddBookmarkDialog } from "./AddBookmarkDialog";

beforeAll(installMatchMedia);
afterEach(() => {
  cleanup();
  createBookmark.mockClear();
});

function renderDialog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AddBookmarkDialog open onClose={() => undefined} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("AddBookmarkDialog tags", () => {
  it("sends the chips and what is still typed with the new bookmark", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("URL"), { target: { value: "https://example.com/a" } });
    const tags = screen.getByLabelText(/^Tags/);
    fireEvent.change(tags, { target: { value: "Design" } });
    fireEvent.keyDown(tags, { key: "Enter" });
    fireEvent.change(tags, { target: { value: "to read" } });
    fireEvent.submit(screen.getByLabelText("URL").closest("form") as HTMLFormElement);

    await waitFor(() => expect(createBookmark).toHaveBeenCalledTimes(1));
    expect(createBookmark.mock.calls[0]?.[0]).toMatchObject({
      url: "https://example.com/a",
      tags: [
        { name: "design", source: "manual" },
        { name: "to-read", source: "manual" },
      ],
    });
  });

  it("sends no tags field when none were added", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("URL"), { target: { value: "https://example.com/b" } });
    fireEvent.submit(screen.getByLabelText("URL").closest("form") as HTMLFormElement);
    await waitFor(() => expect(createBookmark).toHaveBeenCalledTimes(1));
    expect(createBookmark.mock.calls[0]?.[0]).not.toHaveProperty("tags", expect.anything());
  });

  it("offers the vault's existing tags", async () => {
    renderDialog();
    // The dialog renders in a portal.
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Add tag / })).toHaveLength(2));
    expect(document.querySelector("datalist")).toBeNull();
  });
});
