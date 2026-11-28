import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "./config";
import { defaultFolderName, describeTabs, planTabs, saveTabs } from "./saveTabs";

const config = { ...DEFAULT_CONFIG, serverUrl: "https://vault.example.com", deviceToken: "st_x" };

beforeEach(() => {
  (globalThis as unknown as { browser: unknown }).browser = { storage: { local: { get: async () => ({}) } } };
});

describe("planTabs", () => {
  it("keeps web pages once and counts what it leaves out", () => {
    const plan = planTabs([
      { url: "https://a.example/", title: "A" },
      { url: "https://a.example", title: "A again" },
      { url: "https://a.example/#frag" },
      { url: "chrome://extensions" },
      { url: "about:blank" },
      { url: "file:///tmp/x" },
      { url: "https://secret.example/", incognito: true },
      { url: undefined },
      { url: "http://b.example/x", title: "" },
    ]);
    expect(plan.links).toEqual([
      { url: "https://a.example/", title: "A" },
      { url: "http://b.example/x", title: undefined },
    ]);
    expect(plan.repeated).toBe(2);
    expect(plan.skipped).toBe(5);
  });

  it("never offers a private window's tab", () => {
    expect(planTabs([{ url: "https://p.example/", incognito: true }]).links).toEqual([]);
  });
});

describe("defaultFolderName", () => {
  it("uses local time with padding", () => {
    expect(defaultFolderName(new Date(2026, 10, 4, 9, 5))).toBe("Tabs 2026-11-04 09:05");
  });
});

function vault(options: { existing?: Set<string>; failAt?: number; status?: number } = {}) {
  const posted: Array<Record<string, unknown>> = [];
  let folderBody: Record<string, unknown> | null = null;
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    if (path === "/api/folders") {
      folderBody = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ folder: { id: "nf", name: (folderBody as { name: string }).name, parentId: null } }), { status: 201 });
    }
    const body = JSON.parse(String(init.body)) as { url: string; folderId: string };
    posted.push(body);
    if (options.failAt !== undefined && posted.length > options.failAt) {
      return new Response("{}", { status: options.status ?? 500 });
    }
    const created = !options.existing?.has(body.url);
    return new Response(JSON.stringify({ created, bookmark: { id: `b${posted.length}`, title: "t", folderName: created ? "X" : "Elsewhere" } }), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetchImpl, posted, folderBody: () => folderBody };
}

describe("saveTabs", () => {
  const tabs = Array.from({ length: 10 }, (_, i) => ({ url: `https://t${i}.example/`, title: `T${i}` }));

  it("creates one top-level folder and saves every tab into it", async () => {
    const v = vault();
    const outcome = await saveTabs("My tabs", [...tabs, { url: "chrome://x" }], { config, fetchImpl: v.fetchImpl });
    expect(v.folderBody()).toEqual({ name: "My tabs", parentId: null });
    expect(v.posted).toHaveLength(10);
    expect(v.posted.every((p) => p.folderId === "nf")).toBe(true);
    expect(outcome).toMatchObject({ ok: true, saved: 10, existing: 0, failed: 0, skipped: 1, folderName: "My tabs" });
  });

  it("puts the given tags on every tab, and none when there are none", async () => {
    const v = vault();
    await saveTabs("n", tabs.slice(0, 3), { config, fetchImpl: v.fetchImpl }, ["research", "q4"]);
    expect(v.posted.every((p) => JSON.stringify(p.tags) === JSON.stringify([{ name: "research", source: "manual" }, { name: "q4", source: "manual" }]))).toBe(true);
    const w = vault();
    await saveTabs("n", tabs.slice(0, 2), { config, fetchImpl: w.fetchImpl });
    expect(w.posted.every((p) => p.tags === undefined)).toBe(true);
  });

  it("counts tabs the vault already had", async () => {
    const v = vault({ existing: new Set(["https://t1.example/", "https://t2.example/"]) });
    const outcome = await saveTabs("n", tabs, { config, fetchImpl: v.fetchImpl });
    expect(outcome).toMatchObject({ ok: true, saved: 8, existing: 2 });
  });

  it("does nothing when no tab can be saved", async () => {
    const v = vault();
    const outcome = await saveTabs("n", [{ url: "about:blank" }], { config, fetchImpl: v.fetchImpl });
    expect(outcome).toMatchObject({ ok: false });
    expect(v.folderBody()).toBeNull();
  });

  it("stops early when the key is rejected, and says what was saved", async () => {
    const v = vault({ failAt: 3, status: 401 });
    const outcome = await saveTabs("n", tabs, { config, fetchImpl: v.fetchImpl });
    expect(outcome.ok).toBe(false);
    expect(v.posted.length).toBeLessThan(10);
    if (!outcome.ok) expect(outcome.message).toMatch(/rejected this browser/);
  });

  it("keeps going past a single refused tab", async () => {
    const v = vault({ failAt: 8, status: 500 });
    const outcome = await saveTabs("n", tabs, { config, fetchImpl: v.fetchImpl });
    expect(outcome).toMatchObject({ ok: true, saved: 8, failed: 2 });
  });

  it("reports a refused folder name without saving anything", async () => {
    const fetchImpl = (async () => new Response("{}", { status: 409 })) as unknown as typeof fetch;
    const outcome = await saveTabs("dup", tabs, { config, fetchImpl });
    expect(outcome).toMatchObject({ ok: false });
    if (!outcome.ok) expect(outcome.message).toMatch(/already exists/);
  });
});

describe("describeTabs", () => {
  it("summarizes without addresses or titles", () => {
    const text = describeTabs({ ok: true, folderId: "f", folderName: "Tabs", saved: 8, existing: 2, failed: 0, skipped: 1, repeated: 0 });
    expect(text).toEqual({ kind: "saved", title: "Saved", detail: "Added 8 tabs to Tabs. 2 already saved elsewhere, 1 not web pages." });
  });

  it("says Failed when nothing could be saved", () => {
    expect(describeTabs({ ok: true, folderId: "f", folderName: "Tabs", saved: 0, existing: 0, failed: 3, skipped: 0, repeated: 0 }).title).toBe("Failed");
    expect(describeTabs({ ok: false, message: "No." })).toEqual({ kind: "failed", title: "Failed", detail: "No." });
  });

  it("uses the singular", () => {
    expect(describeTabs({ ok: true, folderId: "f", folderName: "T", saved: 1, existing: 0, failed: 0, skipped: 0, repeated: 1 }).detail).toBe(
      "Added 1 tab to T. 1 repeat left out.",
    );
  });
});
