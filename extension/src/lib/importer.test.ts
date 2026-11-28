import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG, type ExtensionConfig } from "./config";
import { applyImport, failFor, ImportError, importMessage, previewImport, skipLines, undoImport } from "./importer";

const paired: ExtensionConfig = { ...DEFAULT_CONFIG, serverUrl: "http://vault.test/", deviceToken: "st_key" };

function reply(status: number, body: unknown): typeof fetch {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
}

async function failure(run: () => Promise<unknown>): Promise<ImportError> {
  try {
    await run();
  } catch (error) {
    return error as ImportError;
  }
  throw new Error("expected a failure");
}

describe("previewImport", () => {
  it("posts the file as the body with the device key and the chosen options", async () => {
    const fetchImpl = reply(200, { previewId: "imp_1", counts: { skipped: {} } });
    const file = new Blob(["<dl></dl>"]);
    await previewImport(paired, file, { format: "xbel", parentId: "f 1" }, fetchImpl);

    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://vault.test/api/import/preview?format=xbel&parentId=f+1");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(file);
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer st_key");
    expect(headers["content-type"]).toBe("application/octet-stream");
  });

  it("refuses an empty file and an unpaired browser before any request", async () => {
    const fetchImpl = vi.fn();
    expect((await failure(() => previewImport(paired, new Blob([]), {}, fetchImpl as never))).code).toBe("empty_file");
    expect((await failure(() => previewImport(DEFAULT_CONFIG, new Blob(["x"]), {}, fetchImpl as never))).code).toBe("not_paired");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("turns the server's error codes into fixed texts", async () => {
    const cases: Array<[number, string, string]> = [
      [422, "unknown_format", "unknown_format"],
      [422, "unreadable_file", "unreadable_file"],
      [413, "file_too_large", "file_too_large"],
      [401, "unauthorized", "rejected_key"],
      [400, "validation_error", "too_deep"],
      [500, "internal_error", "server"],
    ];
    for (const [status, code, want] of cases) {
      const error = await failure(() => previewImport(paired, new Blob(["x"]), {}, reply(status, { error: { code, message: "https://secret.example/leak" } })));
      expect(error.code).toBe(want);
      expect(error.message).toBe(importMessage(want as never));
      expect(error.message).not.toContain("secret.example");
    }
  });

  it("reports an unreachable server and a reply that is not JSON", async () => {
    const down = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    expect((await failure(() => previewImport(paired, new Blob(["x"]), {}, down))).code).toBe("unreachable");
    const html = vi.fn(async () => new Response("<html>", { status: 502 })) as unknown as typeof fetch;
    expect((await failure(() => previewImport(paired, new Blob(["x"]), {}, html))).code).toBe("server");
  });
});

describe("applyImport and undoImport", () => {
  it("applies a preview and returns the result", async () => {
    const fetchImpl = reply(201, { import: { id: "i1", rootFolderId: "r", folders: 2, bookmarks: 5, duplicates: 0 } });
    expect(await applyImport(paired, "imp_1", fetchImpl)).toMatchObject({ id: "i1", bookmarks: 5 });
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://vault.test/api/import");
    expect(init.body).toBe(JSON.stringify({ previewId: "imp_1" }));
  });

  it("asks to choose the file again when the preview expired", async () => {
    const error = await failure(() => applyImport(paired, "imp_1", reply(410, { error: { code: "preview_expired" } })));
    expect(error.code).toBe("preview_expired");
  });

  it("undoes once; a second undo is reported as done already", async () => {
    expect(await undoImport(paired, "i 1", reply(200, { undone: { bookmarks: 5, folders: 2 } }))).toEqual({ bookmarks: 5, folders: 2 });
    const error = await failure(() => undoImport(paired, "i1", reply(409, { error: { code: "conflict" } })));
    expect(error.code).toBe("already_undone");
  });
});

describe("failFor and skipLines", () => {
  it("falls back on the status when the code is unknown", () => {
    expect(failFor(403, "")).toBe("rejected_key");
    expect(failFor(404, "")).toBe("not_found");
    expect(failFor(410, "")).toBe("preview_expired");
    expect(failFor(418, "teapot")).toBe("server");
  });

  it("lists skipped reasons, most numerous first", () => {
    expect(skipLines({ unsupported_scheme: 1, already_in_vault: 4, empty_url: 0 })).toEqual([
      "4 already in your vault",
      "1 not an http or https address",
    ]);
  });
});
