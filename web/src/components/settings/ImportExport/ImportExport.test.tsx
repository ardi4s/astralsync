// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../lib/api";
import type { ImportPreview } from "../../../lib/types";
import { installMatchMedia } from "../../../test-utils/matchMedia";

const previewImport = vi.fn();
const applyImport = vi.fn();
const undoImport = vi.fn();

vi.mock("../../../lib/api", async (original) => ({
  ...(await original<typeof import("../../../lib/api")>()),
  previewImport: (...args: unknown[]) => previewImport(...args),
  applyImport: (...args: unknown[]) => applyImport(...args),
  undoImport: (...args: unknown[]) => undoImport(...args),
  getFolders: vi.fn(async () => ({
    folders: [
      { id: "inbox", name: "Inbox", parentId: null, systemKind: "inbox", position: 0, version: 1, count: 2 },
      { id: "work", name: "Work", parentId: null, systemKind: "custom", position: 1, version: 1, count: 0 },
    ],
  })),
}));

import { ExportPanel } from "./ExportPanel";
import { ImportPanel } from "./ImportPanel";

const FORMATS = [
  { id: "netscape-html", label: "Bookmarks HTML (Netscape)" },
  { id: "pocket-csv", label: "Pocket export (CSV)" },
];

function preview(overrides: Partial<ImportPreview> = {}): ImportPreview {
  return {
    previewId: "imp_1",
    format: FORMATS[0]!,
    formats: FORMATS,
    counts: { folders: 2, total: 5, new: 3, tags: 4, skipped: { already_in_vault: 1, unsupported_scheme: 1 } },
    samples: [{ title: "First one", url: "https://example.com/1", folder: "Reading" }],
    expiresAt: "2026-11-28T12:00:00Z",
    ...overrides,
  };
}

function renderPanel(ui = <ImportPanel />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

function pick(name = "bookmarks.html") {
  const file = new File(["<dl></dl>"], name, { type: "text/html" });
  fireEvent.change(screen.getByLabelText("Bookmarks file"), { target: { files: [file] } });
  return file;
}

beforeAll(installMatchMedia);
beforeEach(() => {
  previewImport.mockReset();
  applyImport.mockReset();
  undoImport.mockReset();
});
afterEach(cleanup);

describe("ImportPanel", () => {
  it("shows what the server found before anything is imported", async () => {
    previewImport.mockResolvedValue(preview());
    renderPanel();
    const file = pick();

    expect(await screen.findByTestId("import-preview")).toBeTruthy();
    expect(previewImport).toHaveBeenCalledWith(file, { parentId: undefined });
    expect(screen.getByText("bookmarks.html")).toBeTruthy();
    expect(screen.getByText("Skipped: 1 already in your vault")).toBeTruthy();
    expect(screen.getByText("Skipped: 1 not an http or https address")).toBeTruthy();
    expect(screen.getByText("First one")).toBeTruthy();
    expect((screen.getByLabelText("File format") as HTMLSelectElement).value).toBe("netscape-html");
    expect(screen.getByRole("button", { name: "Import 3 bookmarks" })).toBeTruthy();
    expect(applyImport).not.toHaveBeenCalled();
  });

  it("reads the file again when the format is changed by hand", async () => {
    previewImport.mockResolvedValueOnce(preview()).mockResolvedValueOnce(preview({ format: FORMATS[1]! }));
    renderPanel();
    const file = pick();
    await screen.findByTestId("import-preview");

    fireEvent.change(screen.getByLabelText("File format"), { target: { value: "pocket-csv" } });
    await waitFor(() => expect(previewImport).toHaveBeenCalledTimes(2));
    expect(previewImport).toHaveBeenLastCalledWith(file, { format: "pocket-csv", parentId: undefined });
  });

  it("reads the file again for another target folder", async () => {
    previewImport.mockResolvedValue(preview());
    renderPanel();
    pick();
    await screen.findByTestId("import-preview");
    // Inbox is not a place to import into; Work is.
    await screen.findByRole("option", { name: "Work" });
    expect(screen.queryByRole("option", { name: "Inbox" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Import into"), { target: { value: "work" } });
    await waitFor(() => expect(previewImport).toHaveBeenCalledTimes(2));
    expect(previewImport.mock.calls[1]?.[1]).toEqual({ format: undefined, parentId: "work" });
  });

  it("imports, reports the result and can undo it", async () => {
    previewImport.mockResolvedValue(preview());
    applyImport.mockResolvedValue({ import: { id: "i1", rootFolderId: "root", folders: 3, bookmarks: 3, duplicates: 0 } });
    undoImport.mockResolvedValue({ undone: { bookmarks: 3, folders: 3 } });
    renderPanel();
    pick();
    fireEvent.click(await screen.findByRole("button", { name: "Import 3 bookmarks" }));

    expect(await screen.findByText(/Undo moves these bookmarks to Recently deleted/)).toBeTruthy();
    expect(applyImport).toHaveBeenCalledWith("imp_1");
    expect(screen.getByRole("link", { name: "Open the folder" }).getAttribute("href")).toBe("/bookmarks?folder=root");

    fireEvent.click(screen.getByRole("button", { name: /Undo this import/ }));
    expect(await screen.findByText("Moved 3 bookmarks to Recently deleted. You can restore them there.")).toBeTruthy();
    expect(undoImport).toHaveBeenCalledWith("i1");
  });

  it("will not import a file with nothing new", async () => {
    previewImport.mockResolvedValue(preview({ counts: { folders: 0, total: 2, new: 0, tags: 0, skipped: { already_in_vault: 2 } } }));
    renderPanel();
    pick();
    const button = (await screen.findByRole("button", { name: "Import 0 bookmarks" })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText("There is nothing new to import from this file.")).toBeTruthy();
  });

  it("says why a file was refused, in the server's words, and offers to try again", async () => {
    previewImport.mockRejectedValue(new ApiError(422, "unknown_format", "This file is not a supported bookmark export."));
    renderPanel();
    pick("notes.txt");
    expect((await screen.findByRole("alert")).textContent).toBe("This file is not a supported bookmark export.");
    expect(screen.getByRole("button", { name: "Choose a file" })).toBeTruthy();
    expect(screen.queryByTestId("import-preview")).toBeNull();
  });

  it("reads the file again when the preview has expired", async () => {
    previewImport.mockResolvedValue(preview());
    applyImport.mockRejectedValueOnce(new ApiError(410, "preview_expired", "This preview has expired."));
    renderPanel();
    pick();
    fireEvent.click(await screen.findByRole("button", { name: "Import 3 bookmarks" }));

    await waitFor(() => expect(previewImport).toHaveBeenCalledTimes(2));
    expect((await screen.findByRole("alert")).textContent).toMatch(/read again/);
    expect(screen.getByTestId("import-preview")).toBeTruthy();
    expect(applyImport).toHaveBeenCalledTimes(1);
  });

  it("keeps the preview and shows the error when the import fails", async () => {
    previewImport.mockResolvedValue(preview());
    applyImport.mockRejectedValue(new ApiError(400, "validation_error", "That folder is nested too deeply."));
    renderPanel();
    pick();
    fireEvent.click(await screen.findByRole("button", { name: "Import 3 bookmarks" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That folder is nested too deeply.");
    expect(screen.getByTestId("import-preview")).toBeTruthy();
  });

  it("cancels back to the start without writing", async () => {
    previewImport.mockResolvedValue(preview());
    renderPanel();
    pick();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("import-preview")).toBeNull();
    expect(applyImport).not.toHaveBeenCalled();
  });
});

describe("ExportPanel", () => {
  it("links the download to the chosen format and folder", async () => {
    renderPanel(<ExportPanel />);
    const link = () => screen.getByRole("link", { name: /Download/ }) as HTMLAnchorElement;
    expect(link().getAttribute("href")).toBe("/api/export?format=netscape-html");
    expect(link().hasAttribute("download")).toBe(true);

    fireEvent.change(screen.getByLabelText("Export format"), { target: { value: "csv" } });
    await screen.findByRole("option", { name: "Work" });
    fireEvent.change(screen.getByLabelText("What to export"), { target: { value: "work" } });
    expect(link().getAttribute("href")).toBe("/api/export?format=csv&folderId=work");
    expect(screen.getByText(/Raindrop/)).toBeTruthy();
  });
});
