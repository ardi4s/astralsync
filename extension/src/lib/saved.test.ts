import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "./config";
import { editBookmark, findSaved, parseTags, sameAddress, saveWithDetails, searchTerm } from "./saved";

const config = { ...DEFAULT_CONFIG, serverUrl: "https://vault.example.com", deviceToken: "st_x" };

const bm = (url: string, extra = {}) => ({
  id: "b1",
  title: "T",
  url,
  description: "",
  folderId: "f1",
  folderName: "Reading",
  tags: [],
  ...extra,
});

function router(routes: Record<string, (init: RequestInit) => unknown>, calls: string[] = []): typeof fetch {
  return (async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${new URL(url).pathname}`;
    calls.push(key);
    const handler = routes[key];
    if (!handler) return new Response("{}", { status: 404 });
    return new Response(JSON.stringify(handler(init)), { status: 200 });
  }) as unknown as typeof fetch;
}

describe("sameAddress and searchTerm", () => {
  it("treats the vault's duplicates as the same", () => {
    expect(sameAddress("https://Example.com/a/#top", "https://example.com/a")).toBe(true);
    expect(sameAddress("https://example.com", "https://example.com/")).toBe(true);
    expect(sameAddress("https://example.com/a?x=1", "https://example.com/a?x=2")).toBe(false);
  });

  it("searches without scheme, fragment or trailing slash", () => {
    expect(searchTerm("https://example.com/a/b/?x=1#frag")).toBe("example.com/a/b/?x=1");
    expect(searchTerm("https://example.com/")).toBe("example.com");
  });
});

describe("findSaved", () => {
  it("finds the exact address among partial matches", async () => {
    const fetchImpl = router({
      "GET /api/bookmarks": () => ({ bookmarks: [bm("https://example.com/page-two"), bm("https://example.com/page", { id: "hit" })] }),
    });
    const found = await findSaved("https://example.com/page/", { config, fetchImpl });
    expect(found?.id).toBe("hit");
  });

  it("returns null for no match, a non-web address, or an unreachable vault", async () => {
    expect(await findSaved("https://example.com/x", { config, fetchImpl: router({ "GET /api/bookmarks": () => ({ bookmarks: [] }) }) })).toBeNull();
    expect(await findSaved("chrome://extensions", { config, fetchImpl: router({}) })).toBeNull();
    const down = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await findSaved("https://example.com/x", { config, fetchImpl: down })).toBeNull();
  });
});

describe("parseTags", () => {
  it("writes the dashboard's form: lower case, spaces as hyphens, no empties or repeats, in order", () => {
    expect(parseTags(" go, Rust ,,go\nGO, web ")).toEqual(["go", "rust", "web"]);
    expect(parseTags("UX Research,  to   read")).toEqual(["ux-research", "to-read"]);
  });

  it("limits the count and the length", () => {
    expect(parseTags(Array.from({ length: 80 }, (_, i) => `t${i}`).join(","))).toHaveLength(50);
    expect(parseTags("x".repeat(100))[0]).toHaveLength(64);
  });
});

describe("saveWithDetails", () => {
  const created = () => ({ created: true, bookmark: { id: "b1", title: "Page", folderName: "Reading" } });

  it("saves without a second call when nothing else was typed", async () => {
    const calls: string[] = [];
    const fetchImpl = router({ "POST /api/bookmarks": created }, calls);
    const result = await saveWithDetails("https://example.com/p", { title: "Page", folderId: "f1", notes: "", tags: [] }, { config, fetchImpl });
    expect(result.status).toBe("saved");
    expect(calls).toEqual(["POST /api/bookmarks"]);
  });

  it("then applies tags and notes with PATCH", async () => {
    let patch: Record<string, unknown> = {};
    const calls: string[] = [];
    const fetchImpl = router(
      {
        "POST /api/bookmarks": created,
        "PATCH /api/bookmarks/b1": (init) => {
          patch = JSON.parse(String(init.body));
          return { bookmark: bm("https://example.com/p", { title: "Mine" }) };
        },
      },
      calls,
    );
    const result = await saveWithDetails(
      "https://example.com/p",
      { title: "Mine", folderId: "f1", notes: "why", tags: ["go", "web"] },
      { config, fetchImpl },
    );
    expect(calls).toEqual(["POST /api/bookmarks", "PATCH /api/bookmarks/b1"]);
    expect(patch).toEqual({
      title: "Mine",
      description: "why",
      folderId: "f1",
      tags: [{ name: "go", source: "manual" }, { name: "web", source: "manual" }],
    });
    expect(result.status).toBe("saved");
  });

  it("sends the tags with the save, so tags alone need no second call", async () => {
    let body: Record<string, unknown> = {};
    const calls: string[] = [];
    const fetchImpl = router(
      {
        "POST /api/bookmarks": (init) => {
          body = JSON.parse(String(init.body));
          return created();
        },
      },
      calls,
    );
    await saveWithDetails("https://example.com/p", { title: "Page", folderId: "f1", notes: "", tags: ["go"] }, { config, fetchImpl });
    expect(calls).toEqual(["POST /api/bookmarks"]);
    expect(body.tags).toEqual([{ name: "go", source: "manual" }]);
  });

  it("keeps the tags an already saved link had when notes are applied afterwards", async () => {
    let patch: Record<string, unknown> = {};
    const fetchImpl = router({
      "POST /api/bookmarks": () => ({
        created: false,
        bookmark: { id: "b1", title: "Page", folderName: "Reading", tags: [{ name: "old" }, { name: "go" }] },
      }),
      "PATCH /api/bookmarks/b1": (init) => {
        patch = JSON.parse(String(init.body));
        return { bookmark: bm("https://example.com/p") };
      },
    });
    await saveWithDetails("https://example.com/p", { title: "Page", folderId: "f1", notes: "why", tags: ["go", "new"] }, { config, fetchImpl });
    expect((patch.tags as Array<{ name: string }>).map((tag) => tag.name)).toEqual(["old", "go", "new"]);
  });

  it("reports a failed second step instead of pretending it saved everything", async () => {
    const fetchImpl = router({ "POST /api/bookmarks": created });
    const result = await saveWithDetails("https://example.com/p", { title: "Page", folderId: "", notes: "n", tags: [] }, { config, fetchImpl });
    expect(result.status).toBe("failed");
  });
});

describe("editBookmark", () => {
  it("reports the bookmark as updated", async () => {
    const fetchImpl = router({ "PATCH /api/bookmarks/b1": () => ({ bookmark: bm("https://example.com/p") }) });
    const result = await editBookmark("b1", { title: "T", folderId: "f1", notes: "", tags: [] }, { config, fetchImpl });
    expect(result).toMatchObject({ status: "exists", message: "Updated in Reading." });
  });
});
