import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "./config";
import { RECENT_LIMIT, loadRecent, mergeRecent, promote } from "./recent";

const config = { ...DEFAULT_CONFIG, serverUrl: "https://vault.example.com", deviceToken: "st_x" };

const h = (id: string, at: string) => ({ id, url: `https://h.example/${id}`, title: id, visitedAt: at, deviceName: "A" });
const t = (id: string, at: string) => ({ id, url: `https://t.example/${id}`, title: id, lastSeenAt: at, deviceName: "B" });

describe("mergeRecent", () => {
  it("interleaves history and tabs, newest first", () => {
    const items = mergeRecent(
      [h("h1", "2026-11-24T10:00:00Z"), h("h2", "2026-11-24T08:00:00Z")],
      [t("t1", "2026-11-24T09:00:00Z")],
    );
    expect(items.map((i) => `${i.kind}:${i.id}`)).toEqual(["history:h1", "tab:t1", "history:h2"]);
  });

  it("stops at the limit", () => {
    const many = Array.from({ length: 50 }, (_, i) => h(`h${i}`, new Date(2026, 10, 24, 0, i).toISOString()));
    expect(mergeRecent(many, [])).toHaveLength(RECENT_LIMIT);
  });
});

describe("loadRecent", () => {
  it("reads both lists", async () => {
    const fetchImpl = (async (url: string) => {
      const path = new URL(url).pathname;
      return new Response(
        JSON.stringify(path === "/api/history" ? { events: [h("h1", "2026-11-24T10:00:00Z")] } : { tabs: [t("t1", "2026-11-24T11:00:00Z")] }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const result = await loadRecent({ config, fetchImpl });
    expect(result.ok && result.items.map((i) => i.id)).toEqual(["t1", "h1"]);
  });

  it("explains a failure in words", async () => {
    const fetchImpl = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
    const result = await loadRecent({ config, fetchImpl });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.message).toMatch(/rejected this browser/);
  });
});

describe("promote", () => {
  it("posts to the right route for each kind", async () => {
    const paths: string[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      paths.push(`${init.method} ${new URL(url).pathname}`);
      return new Response(JSON.stringify({ created: true, bookmark: { id: "b", title: "x", folderName: "Stash" } }), { status: 201 });
    }) as unknown as typeof fetch;
    const a = await promote({ id: "h 1", kind: "history" }, { config, fetchImpl });
    const b = await promote({ id: "t1", kind: "tab" }, { config, fetchImpl });
    expect(paths).toEqual(["POST /api/history/h%201/promote", "POST /api/tabs/t1/promote"]);
    expect(a).toMatchObject({ status: "saved", message: "Saved to Stash." });
    expect(b.status).toBe("saved");
  });

  it("says when it was already a bookmark, and when promoting failed", async () => {
    const exists = (async () =>
      new Response(JSON.stringify({ created: false, bookmark: { id: "b", title: "x", folderName: "Reading" } }), { status: 200 })) as unknown as typeof fetch;
    expect(await promote({ id: "1", kind: "tab" }, { config, fetchImpl: exists })).toMatchObject({ status: "exists" });
    const gone = (async () => new Response("{}", { status: 404 })) as unknown as typeof fetch;
    expect(await promote({ id: "1", kind: "tab" }, { config, fetchImpl: gone })).toMatchObject({ status: "failed", code: "not_found" });
  });
});
