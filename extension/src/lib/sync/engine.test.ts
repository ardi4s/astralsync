import { describe, expect, it } from "vitest";
import { FailsafeError, RESUME_WINDOW_MS, syncBookmarks, type SyncOptions, type SyncReport } from "./engine";
import { DeletionGuardError } from "./serverApi";
import { MemoryStateStore } from "./state";
import { FakeLocal } from "./testing/fakeLocal";
import { FakeServer } from "./testing/fakeServer";

type Device = ReturnType<typeof makeDevice>;

function makeDevice(server: FakeServer, name: string) {
  const local = new FakeLocal();
  const store = new MemoryStateStore();
  let runs = 0;
  return {
    name,
    local,
    store,
    sync(options: Partial<SyncOptions> = {}): Promise<SyncReport> {
      runs += 1;
      return syncBookmarks(
        { local, server: server.api(name), store },
        { deletes: false, runId: `${name}${runs}`, ...options },
      );
    },
  };
}

function folderId(local: FakeLocal, title: string): string {
  return local.find(title);
}

/** Syncs a device until a run changes nothing. Returns how many runs it took. */
async function settle(device: Device, options: Partial<SyncOptions> = {}): Promise<number> {
  for (let run = 1; run <= 6; run++) {
    const report = await device.sync(options);
    const quiet =
      [report.created, report.updated, report.moved, report.deleted, report.reordered].every(
        (counts) => counts.local === 0 && counts.server === 0,
      ) && report.localErrors === 0;
    if (quiet) return run;
  }
  throw new Error("did not settle");
}

describe("first run", () => {
  it("brings the vault's folders and bookmarks into an empty browser folder", async () => {
    const server = new FakeServer();
    server.addBookmark("Go", "https://go.dev/");
    const a = makeDevice(server, "a");
    const report = await a.sync();
    expect(report.firstRun).toBe(true);
    expect(a.local.shape()).toBe("Bookmarks bar{},Other bookmarks{},Stash{Go|https://go.dev/},Mobile bookmarks{}");
    expect(a.local.shape()).toBe(server.shape());
  });

  it("sends what the browser already has and keeps the vault's folders", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    const docs = a.local.addFolder("Docs");
    a.local.addBookmark("MDN", "https://developer.mozilla.org/", docs);
    a.local.addFolder("Empty");
    await settle(a);
    expect(server.shape()).toContain("Docs{MDN|https://developer.mozilla.org/}");
    expect(server.shape()).toContain("Empty{}");
    expect(a.local.shape()).toBe(server.shape());
  });

  it("puts a bookmark saved straight into the root into Stash, on both sides", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    a.local.addBookmark("Loose", "https://example.com/loose");
    // One run is enough: the new bookmark is sent and moved into Stash here too.
    await a.sync();
    expect(server.shape()).toContain("Stash{Loose|https://example.com/loose}");
    expect(a.local.shape()).toBe(server.shape());
    await a.sync();
    a.local.addBookmark("Later", "https://example.com/later");
    await a.sync();
    expect(a.local.shape()).toBe(server.shape());
  });

  it("does not duplicate what both sides already have", async () => {
    const server = new FakeServer();
    server.addBookmark("Go (vault)", "https://go.dev/", server.addFolder("Dev"));
    const a = makeDevice(server, "a");
    const dev = a.local.addFolder("dev");
    a.local.addBookmark("Go (browser)", "https://go.dev", dev);
    a.local.addBookmark("Loose copy", "https://go.dev/#top");
    const report = await a.sync();
    expect(report.adopted).toBeGreaterThan(0);
    await settle(a);
    expect(server.liveRows().filter((row) => row.url.startsWith("https://go.dev"))).toHaveLength(1);
    // The vault's title wins where both have one. The address keeps the spelling the browser used,
    // and the repeated URL in the root is ignored.
    expect(a.local.shape()).toContain("Dev{Go (vault)|https://go.dev}");
    expect(a.local.shape()).toContain("Loose copy|https://go.dev/#top");
  });

  it("ignores unsupported addresses and repeated URLs and never reports a title or URL", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    a.local.addBookmark("Script", "javascript:alert(1)");
    a.local.addBookmark("Internal", "chrome://settings");
    a.local.addBookmark("One", "https://example.com/dup");
    a.local.addBookmark("Two", "https://example.com/dup/");
    const report = await a.sync();
    expect(report.ignored.map((item) => item.reason).sort()).toEqual(["duplicate-url", "unsupported-url", "unsupported-url"]);
    expect(JSON.stringify(report.ignored)).not.toMatch(/example|javascript|chrome/);
    expect(a.local.has(a.local.find("Script"))).toBe(true); // left where it was
    expect(server.shape()).toContain("One|https://example.com/dup");
    expect(server.shape()).not.toContain("Two");
  });
});

describe("two browsers", () => {
  it("carries folders, nesting and order across", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    const b = makeDevice(server, "b");
    await a.sync();
    await b.sync();

    const reading = a.local.addFolder("Reading", folderId(a.local, "Other bookmarks"));
    const go = a.local.addFolder("Go", reading);
    a.local.addBookmark("Tour", "https://go.dev/tour", go);
    a.local.addBookmark("Blog", "https://go.dev/blog", go);
    a.local.addBookmark("Spec", "https://go.dev/ref/spec", reading);
    await settle(a);
    await settle(b);

    expect(b.local.shape()).toBe(a.local.shape());
    expect(b.local.shape()).toBe(server.shape());
    expect(b.local.shape()).toContain("Reading{Go{Tour|https://go.dev/tour,Blog|https://go.dev/blog},Spec|https://go.dev/ref/spec}");
  });

  it("carries a rename, a move, a URL change and a reorder", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    const b = makeDevice(server, "b");
    const stash = server.stash;
    server.addBookmark("One", "https://example.com/1", stash);
    server.addBookmark("Two", "https://example.com/2", stash);
    server.addBookmark("Three", "https://example.com/3", stash);
    await a.sync();
    await b.sync();

    const barId = folderId(a.local, "Bookmarks bar");
    a.local.rename(a.local.find("One"), "Uno");
    a.local.moveTo(a.local.find("Two"), barId);
    a.local.setUrl(a.local.find("Three"), "https://example.com/three-moved");
    await settle(a);
    await settle(b);
    expect(b.local.shape()).toBe(a.local.shape());
    expect(b.local.shape()).toBe(server.shape());
    expect(b.local.shape()).toContain("Bookmarks bar{Two|https://example.com/2}");
    expect(b.local.shape()).toContain("Uno|https://example.com/1");
    expect(b.local.shape()).toContain("Three|https://example.com/three-moved");

    // Reorder in the second browser.
    const stashId = folderId(b.local, "Stash");
    b.local.moveTo(b.local.find("Three"), stashId, 0);
    await settle(b);
    await settle(a);
    expect(a.local.shape()).toContain("Stash{Three|https://example.com/three-moved,Uno|https://example.com/1}");
    expect(a.local.shape()).toBe(server.shape());
  });

  it("applies what changed in the vault meanwhile", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    await a.sync();
    const dashboardFolder = server.addFolder("From dashboard");
    server.addBookmark("Fresh", "https://example.com/fresh", dashboardFolder);
    server.edit(server.addBookmark("Old title", "https://example.com/old"), { title: "New title" });
    await settle(a);
    expect(a.local.shape()).toBe(server.shape());
    expect(a.local.shape()).toContain("From dashboard{Fresh|https://example.com/fresh}");
  });

  it("lets the vault win when both renamed the same bookmark", async () => {
    const server = new FakeServer();
    const id = server.addBookmark("Shared", "https://example.com/shared");
    const a = makeDevice(server, "a");
    await a.sync();
    a.local.rename(a.local.find("Shared"), "Mine");
    server.edit(id, { title: "Theirs" });
    await settle(a);
    expect(a.local.shape()).toContain("Theirs|https://example.com/shared");
    expect(server.shape()).toContain("Theirs|https://example.com/shared");
  });

  it("repairs a system folder the user renamed or moved", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    await a.sync();
    a.local.rename(folderId(a.local, "Stash"), "My stuff");
    a.local.moveTo(folderId(a.local, "Mobile bookmarks"), folderId(a.local, "Other bookmarks"));
    await settle(a);
    expect(a.local.shape()).toBe(server.shape());
    expect(a.local.shape()).toContain("Stash{}");
    expect(server.shape()).not.toContain("My stuff");
  });

  it("does nothing on a run when nothing changed", async () => {
    const server = new FakeServer();
    server.addBookmark("One", "https://example.com/1");
    const a = makeDevice(server, "a");
    await settle(a);
    const calls = server.opCalls;
    const report = await a.sync();
    expect(server.opCalls).toBe(calls);
    expect(a.local.writes).toBeGreaterThan(0);
    const writes = a.local.writes;
    await a.sync();
    expect(a.local.writes).toBe(writes);
    expect(report.created).toEqual({ local: 0, server: 0 });
  });

  it("reads a long change feed page by page", async () => {
    const server = new FakeServer();
    server.pageSize = 3;
    const a = makeDevice(server, "a");
    await a.sync();
    for (let i = 0; i < 10; i++) server.addBookmark(`B${i}`, `https://example.com/p${i}`);
    // Ten additions in a small vault stop for review; the owner approves.
    await expect(a.sync()).rejects.toBeInstanceOf(FailsafeError);
    await a.sync({ confirmDeletes: true });
    await settle(a);
    expect(a.local.shape()).toBe(server.shape());
  });

  it("falls back to a snapshot when the vault no longer holds the history", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    await a.sync();
    server.addBookmark("Later", "https://example.com/later");
    server.purgeHistory();
    const report = await a.sync();
    expect(report.snapshot).toBe(true);
    expect(a.local.shape()).toBe(server.shape());
  });
});

describe("deletions are held back by default", () => {
  it("does not bring a locally deleted bookmark back, and does not delete it in the vault", async () => {
    const server = new FakeServer();
    server.addBookmark("Keep", "https://example.com/keep");
    server.addBookmark("Drop", "https://example.com/drop");
    const a = makeDevice(server, "a");
    await a.sync();
    a.local.delete(a.local.find("Drop"));
    const report = await a.sync();
    expect(report.held).toBe(1);
    expect(a.local.shape()).not.toContain("Drop");
    expect(server.shape()).toContain("Drop|https://example.com/drop");
    // And it stays that way on the following runs.
    await a.sync();
    expect(a.local.shape()).not.toContain("Drop");
  });
});

describe("deletions", () => {
  async function pair() {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    const b = makeDevice(server, "b");
    return { server, a, b };
  }

  it("carries a deletion in the browser to the vault and to the other browser", async () => {
    const { server, a, b } = await pair();
    server.addBookmark("Keep", "https://example.com/keep");
    server.addBookmark("Drop", "https://example.com/drop");
    await a.sync({ deletes: true });
    await b.sync({ deletes: true });

    a.local.delete(a.local.find("Drop"));
    await settle(a, { deletes: true });
    expect(server.shape()).not.toContain("Drop");
    await settle(b, { deletes: true });
    expect(b.local.shape()).toBe(server.shape());
    expect(b.local.shape()).not.toContain("Drop");
  });

  it("carries a deletion in the vault to the browser", async () => {
    const { server, a } = await pair();
    const id = server.addBookmark("Drop", "https://example.com/drop");
    await a.sync({ deletes: true });
    server.remove(id);
    await settle(a, { deletes: true });
    expect(a.local.shape()).not.toContain("Drop");
    expect(a.local.shape()).toBe(server.shape());
  });

  it("deletes a folder and what is in it", async () => {
    const { server, a, b } = await pair();
    const docs = server.addFolder("Docs");
    server.addBookmark("One", "https://example.com/1", docs);
    server.addBookmark("Two", "https://example.com/2", docs);
    await a.sync({ deletes: true });
    await b.sync({ deletes: true });
    a.local.delete(a.local.find("Docs"));
    await settle(a, { deletes: true });
    await settle(b, { deletes: true });
    expect(server.shape()).not.toContain("Docs");
    expect(b.local.shape()).toBe(server.shape());
  });

  it("lets an edit in the vault beat a delete in the browser", async () => {
    const { server, a } = await pair();
    const id = server.addBookmark("Contested", "https://example.com/contested");
    await a.sync({ deletes: true });
    a.local.delete(a.local.find("Contested"));
    server.touch(id); // edited in the dashboard (tags, notes, ...)
    await settle(a, { deletes: true });
    expect(server.shape()).toContain("Contested|https://example.com/contested");
    expect(a.local.shape()).toContain("Contested|https://example.com/contested");
  });

  it("lets an edit in the browser beat a delete in the vault", async () => {
    const { server, a } = await pair();
    const id = server.addBookmark("Contested", "https://example.com/contested");
    await a.sync({ deletes: true });
    server.remove(id);
    a.local.rename(a.local.find("Contested"), "Edited here");
    await settle(a, { deletes: true });
    expect(a.local.shape()).toContain("Edited here|https://example.com/contested");
    expect(server.shape()).toContain("Edited here|https://example.com/contested");
  });

  it("keeps a folder that gained a bookmark elsewhere while it was deleted here", async () => {
    const { server, a } = await pair();
    const docs = server.addFolder("Docs");
    server.addBookmark("Old", "https://example.com/old", docs);
    await a.sync({ deletes: true });
    a.local.delete(a.local.find("Docs"));
    server.addBookmark("New", "https://example.com/new", docs);
    await settle(a, { deletes: true });
    expect(server.shape()).toContain("Docs{New|https://example.com/new}");
    expect(a.local.shape()).toBe(server.shape());
  });

  it("does not delete anything on the first run", async () => {
    const server = new FakeServer();
    server.addBookmark("Vault only", "https://example.com/v");
    const a = makeDevice(server, "a");
    a.local.addBookmark("Browser only", "https://example.com/b");
    const report = await a.sync({ deletes: true });
    expect(report.deleted).toEqual({ local: 0, server: 0 });
    await settle(a, { deletes: true });
    expect(server.shape()).toContain("Vault only");
    expect(server.shape()).toContain("Browser only");
  });
});

describe("interruptions", () => {
  it("does not duplicate anything when the vault applied a batch but the answer was lost", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    await a.sync();
    a.local.addBookmark("New", "https://example.com/new", folderId(a.local, "Stash"));
    a.local.addFolder("New folder");
    server.failOps(1, "after");
    await expect(a.sync()).rejects.toThrow();
    await settle(a);
    expect(server.liveRows().filter((row) => row.url === "https://example.com/new")).toHaveLength(1);
    expect(server.liveRows().filter((row) => row.title === "New folder")).toHaveLength(1);
    expect(a.local.shape()).toBe(server.shape());
  });

  it("does not lose anything when the vault was unreachable", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    await a.sync();
    a.local.addBookmark("New", "https://example.com/new", folderId(a.local, "Stash"));
    server.failOps(1, "before");
    await expect(a.sync()).rejects.toThrow();
    await settle(a);
    expect(server.shape()).toContain("New|https://example.com/new");
  });

  it("retries a browser write that failed without reading it as a deletion", async () => {
    const server = new FakeServer();
    const a = makeDevice(server, "a");
    await a.sync();
    const dev = server.addFolder("Dev");
    server.addBookmark("Go", "https://go.dev/", dev);
    server.addBookmark("Rust", "https://rust-lang.org/", dev);
    a.local.failWritesFrom(2); // the folder is created, the bookmarks are not
    const failed = await a.sync({ deletes: true });
    expect(failed.localErrors).toBeGreaterThan(0);
    a.local.failWritesFrom(null);
    await settle(a, { deletes: true });
    expect(server.shape()).toContain("Dev{Go|https://go.dev/,Rust|https://rust-lang.org/}");
    expect(a.local.shape()).toBe(server.shape());
  });

  it("starts over when it is pointed at a different folder", async () => {
    const server = new FakeServer();
    server.addBookmark("One", "https://example.com/1");
    const a = makeDevice(server, "a");
    await a.sync();
    const other = new FakeLocal("other-root");
    const report = await syncBookmarks({ local: other, server: server.api("a"), store: a.store }, { deletes: true });
    expect(report.firstRun).toBe(true);
  });
});

describe("failsafe", () => {
  async function vaultWith(count: number) {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < count; i++) server.addBookmark(`B${i}`, `https://example.com/f${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    return { server, a };
  }

  it("stops a run that would delete many bookmarks and writes nothing", async () => {
    const { server, a } = await vaultWith(30);
    for (let i = 0; i < 8; i++) a.local.delete(a.local.find(`B${i}`));
    const calls = server.opCalls;
    const writes = a.local.writes;
    const error = await a.sync({ deletes: true }).catch((caught) => caught);
    expect(error).toBeInstanceOf(FailsafeError);
    expect(error).toMatchObject({ deletes: 8, limit: 6 });
    expect(server.opCalls).toBe(calls);
    expect(a.local.writes).toBe(writes);
    expect(server.liveRows().filter((row) => row.kind === "bookmark")).toHaveLength(30);
    // It stops again on the next run until the owner decides.
    await expect(a.sync({ deletes: true })).rejects.toBeInstanceOf(FailsafeError);
  });

  it("lets an approved run through, including past the vault's guard", async () => {
    const { server, a } = await vaultWith(30);
    for (let i = 0; i < 8; i++) a.local.delete(a.local.find(`B${i}`));
    await expect(a.sync({ deletes: true })).rejects.toBeInstanceOf(FailsafeError);
    await a.sync({ deletes: true, confirmDeletes: true });
    expect(server.liveRows().filter((row) => row.kind === "bookmark")).toHaveLength(22);
    // Afterwards normal runs are quiet.
    await settle(a, { deletes: true });
  });

  it("lets a deletion within the limit through", async () => {
    const { server, a } = await vaultWith(30);
    for (let i = 0; i < 6; i++) a.local.delete(a.local.find(`B${i}`));
    await a.sync({ deletes: true });
    expect(server.liveRows().filter((row) => row.kind === "bookmark")).toHaveLength(24);
  });

  it("stops a mass deletion coming from the vault too", async () => {
    const { server, a } = await vaultWith(10);
    for (const row of server.liveRows().filter((r) => r.kind === "bookmark").slice(0, 7)) server.remove(row.id);
    await expect(a.sync({ deletes: true })).rejects.toBeInstanceOf(FailsafeError);
    expect(a.local.all().filter((node) => node.kind === "bookmark")).toHaveLength(10);
  });

  it("stops a mass addition, but never on the first run", async () => {
    const server = new FakeServer();
    for (let i = 0; i < 40; i++) server.addBookmark(`B${i}`, `https://example.com/first${i}`);
    const a = makeDevice(server, "a");
    const first = await a.sync({ deletes: true });
    expect(first.firstRun).toBe(true);
    for (let i = 0; i < 12; i++) a.local.addBookmark(`N${i}`, `https://example.com/new${i}`, a.local.find("Stash"));
    await expect(a.sync({ deletes: true })).rejects.toMatchObject({ additions: 12, limit: 8 });
  });

  it("turns the vault's deletion guard into a review and keeps the run resumable", async () => {
    const { server, a } = await vaultWith(30);
    for (let i = 0; i < 3; i++) a.local.delete(a.local.find(`B${i}`));
    // The vault counts differently from this browser (other devices, other folders) and refuses.
    const api = server.api("a");
    const refusing = {
      ...api,
      applyOps: async (ops: Parameters<typeof api.applyOps>[0], confirm: boolean) => {
        if (!confirm && ops.some((op) => op.type.startsWith("delete"))) throw new DeletionGuardError(3, 2);
        return api.applyOps(ops, confirm);
      },
    };
    const run = (confirmDeletes: boolean) =>
      syncBookmarks({ local: a.local, server: refusing, store: a.store }, { deletes: true, confirmDeletes });
    const error = await run(false).catch((caught) => caught);
    expect(error).toBeInstanceOf(FailsafeError);
    expect(error).toMatchObject({ fromServer: true, deletes: 3 });
    expect(await a.store.loadRun()).not.toBeNull();
    await run(true);
    expect(await a.store.loadRun()).toBeNull();
    expect(server.liveRows().filter((row) => row.kind === "bookmark")).toHaveLength(27);
  });
});

describe("resume", () => {
  it("does not apply the failsafe again to an interrupted, approved run", async () => {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < 30; i++) server.addBookmark(`B${i}`, `https://example.com/r${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    for (let i = 0; i < 10; i++) a.local.addBookmark(`N${i}`, `https://example.com/n${i}`, a.local.find("Docs"));

    // Approved, but the browser fails half way through writing.
    const vaultMore = server.addFolder("More");
    for (let i = 0; i < 10; i++) server.addBookmark(`M${i}`, `https://example.com/m${i}`, vaultMore);
    a.local.failWritesFrom(4);
    const partial = await a.sync({ deletes: true, confirmDeletes: true });
    expect(partial.localErrors).toBeGreaterThan(0);
    a.local.failWritesFrom(null);

    // The run did not finish cleanly, but it saved its state; the next run is ordinary.
    await settle(a, { deletes: true });
    expect(a.local.shape()).toBe(server.shape());
  });

  it("continues after the vault stopped answering mid-run, without asking again", async () => {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < 30; i++) server.addBookmark(`B${i}`, `https://example.com/q${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    for (let i = 0; i < 12; i++) a.local.delete(a.local.find(`B${i}`));

    await expect(a.sync({ deletes: true })).rejects.toBeInstanceOf(FailsafeError);
    server.failOps(1, "after");
    await expect(a.sync({ deletes: true, confirmDeletes: true })).rejects.toThrow(/network/);

    const resumed = await a.sync({ deletes: true });
    expect(resumed.resumed).toBe(true);
    await settle(a, { deletes: true });
    expect(server.liveRows().filter((row) => row.kind === "bookmark")).toHaveLength(18);
    expect(a.local.shape()).toBe(server.shape());
  });

  it("asks again when more was deleted after the interruption than the run had approved", async () => {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < 40; i++) server.addBookmark(`B${i}`, `https://example.com/g${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    // A small, ordinary run is interrupted after it started writing.
    a.local.delete(a.local.find("B0"));
    server.failOps(1, "after");
    await expect(a.sync({ deletes: true })).rejects.toThrow(/network/);
    // Meanwhile many bookmarks are deleted in the dashboard. The vault's guard does
    // not see deletions that only happen in this browser, so the browser must ask.
    for (const row of server.liveRows().filter((r) => r.kind === "bookmark").slice(0, 19)) server.remove(row.id);
    const before = a.local.all().filter((node) => node.kind === "bookmark").length;
    const error = await a.sync({ deletes: true }).catch((caught) => caught);
    expect(error).toBeInstanceOf(FailsafeError);
    expect(a.local.all().filter((node) => node.kind === "bookmark")).toHaveLength(before);
  });

  it("asks again when the interrupted run is old", async () => {
    let clock = 1_000_000;
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < 30; i++) server.addBookmark(`B${i}`, `https://example.com/o${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true, now: () => clock });
    for (let i = 0; i < 12; i++) a.local.delete(a.local.find(`B${i}`));
    server.failOps(1, "before");
    await expect(a.sync({ deletes: true, confirmDeletes: true, now: () => clock })).rejects.toThrow();
    clock += RESUME_WINDOW_MS + 1;
    await expect(a.sync({ deletes: true, now: () => clock })).rejects.toBeInstanceOf(FailsafeError);
  });

  it("converges after an interruption at any point of a run", async () => {
    for (let failAt = 1; failAt <= 6; failAt++) {
      for (const where of ["server-before", "server-after", "local"] as const) {
        const server = new FakeServer();
        const docs = server.addFolder("Docs");
        for (let i = 0; i < 20; i++) server.addBookmark(`B${i}`, `https://example.com/i${i}`, docs);
        const a = makeDevice(server, "a");
        await a.sync({ deletes: true });
        // A mix of every kind of change on both sides.
        a.local.addFolder("Fresh", a.local.find("Docs"));
        a.local.addBookmark("Local new", "https://example.com/local-new", a.local.find("Fresh"));
        a.local.rename(a.local.find("B1"), "Renamed");
        a.local.delete(a.local.find("B2"));
        a.local.moveTo(a.local.find("B3"), a.local.find("Stash"));
        server.addBookmark("Vault new", "https://example.com/vault-new", docs);
        server.remove(server.liveRows().find((row) => row.title === "B4")!.id);

        if (where === "local") a.local.failWritesFrom(failAt);
        else server.failOps(failAt, where === "server-before" ? "before" : "after");
        await a.sync({ deletes: true }).catch(() => undefined);
        a.local.failWritesFrom(null);
        await settle(a, { deletes: true });

        const label = `${where} at ${failAt}`;
        expect(a.local.shape(), label).toBe(server.shape());
        const urls = server.liveRows().map((row) => row.url).filter(Boolean);
        expect(new Set(urls).size, label).toBe(urls.length);
        expect(server.shape(), label).toContain("Fresh{Local new|https://example.com/local-new}");
        expect(server.shape(), label).toContain("Vault new|https://example.com/vault-new");
        expect(server.shape(), label).not.toMatch(/B2\||B4\|/);
      }
    }
  });
});

describe("strategies", () => {
  async function setup() {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < 20; i++) server.addBookmark(`B${i}`, `https://example.com/s${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    return { server, a, docs };
  }

  it("upload undoes changes made in the vault and keeps the browser's", async () => {
    const { server, a } = await setup();
    a.local.rename(a.local.find("B0"), "Browser rename");
    a.local.addBookmark("Browser new", "https://example.com/browser-new", a.local.find("Docs"));
    const b1 = server.liveRows().find((row) => row.title === "B1")!;
    server.edit(b1.id, { title: "Vault rename" });
    server.addBookmark("Vault new", "https://example.com/vault-new");
    server.remove(server.liveRows().find((row) => row.title === "B2")!.id);

    await a.sync({ deletes: true, strategy: "upload" });
    const vault = server.shape();
    expect(vault).toContain("Browser rename|");
    expect(vault).toContain("Browser new|");
    expect(vault).toContain("B1|https://example.com/s1");
    expect(vault).not.toContain("Vault rename");
    expect(vault).not.toContain("Vault new");
    expect(vault).toContain("B2|https://example.com/s2");
    expect(a.local.shape()).toBe(vault);
  });

  it("download undoes changes made in the browser and takes the vault's", async () => {
    const { server, a } = await setup();
    a.local.rename(a.local.find("B0"), "Browser rename");
    a.local.addBookmark("Browser new", "https://example.com/browser-new", a.local.find("Docs"));
    a.local.delete(a.local.find("B3"));
    const b1 = server.liveRows().find((row) => row.title === "B1")!;
    server.edit(b1.id, { title: "Vault rename" });

    await a.sync({ deletes: true, strategy: "download" });
    const shape = a.local.shape();
    expect(shape).toContain("B0|https://example.com/s0");
    expect(shape).not.toContain("Browser new");
    expect(shape).toContain("B3|https://example.com/s3");
    expect(shape).toContain("Vault rename|");
    expect(shape).toBe(server.shape());
    // Nothing from the browser reached the vault.
    expect(server.shape()).not.toContain("Browser");
  });

  it("never deletes on a first run, whatever the strategy", async () => {
    for (const strategy of ["upload", "download"] as const) {
      const server = new FakeServer();
      server.addBookmark("Vault only", "https://example.com/vault-only");
      const a = makeDevice(server, "a");
      a.local.addBookmark("Browser only", "https://example.com/browser-only", a.local.addFolder("Mine"));
      await a.sync({ deletes: true, strategy });
      expect(server.shape(), strategy).toContain("Vault only");
      expect(server.shape(), strategy).toContain("Browser only");
      expect(a.local.shape(), strategy).toBe(server.shape());
    }
  });

  it("a one-way run still stops for review when it would delete a lot", async () => {
    const { server, a } = await setup();
    for (let i = 0; i < 10; i++) server.addBookmark(`V${i}`, `https://example.com/v${i}`);
    await expect(a.sync({ deletes: true, strategy: "upload" })).rejects.toBeInstanceOf(FailsafeError);
    expect(server.liveRows().filter((row) => row.title.startsWith("V"))).toHaveLength(10);
  });
});

describe("plan only", () => {
  it("reports pending changes on both sides and writes nothing", async () => {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < 4; i++) server.addBookmark(`B${i}`, `https://example.com/p${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    const saved = JSON.stringify(await a.store.load());

    a.local.addBookmark("Local new", "https://example.com/local-new", a.local.find("Docs"));
    a.local.delete(a.local.find("B0"));
    server.addBookmark("Vault new", "https://example.com/vault-new", docs);
    const calls = server.opCalls;
    const writes = a.local.writes;
    const report = await a.sync({ deletes: true, planOnly: true });

    expect(report.pending).toEqual({ server: 2, local: 1 });
    expect(report.preview?.map((item) => `${item.side}:${item.action}:${item.title}`).sort()).toEqual([
      "browser:create:Vault new",
      "vault:create:Local new",
      "vault:delete:B0",
    ]);
    expect(server.opCalls).toBe(calls);
    expect(a.local.writes).toBe(writes);
    expect(JSON.stringify(await a.store.load())).toBe(saved);
    expect(await a.store.loadRun()).toBeNull();
  });

  it("reports changes the failsafe would stop, so the owner sees them", async () => {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    for (let i = 0; i < 20; i++) server.addBookmark(`B${i}`, `https://example.com/q${i}`, docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    for (let i = 0; i < 10; i++) a.local.delete(a.local.find(`B${i}`));
    const report = await a.sync({ deletes: true, planOnly: true });
    expect(report.pending?.server).toBe(10);
  });

  it("matches what the run then does", async () => {
    const server = new FakeServer();
    const docs = server.addFolder("Docs");
    server.addBookmark("One", "https://example.com/one", docs);
    const a = makeDevice(server, "a");
    await a.sync({ deletes: true });
    a.local.addBookmark("Two", "https://example.com/two", a.local.find("Docs"));
    a.local.rename(a.local.find("One"), "Uno");
    server.addBookmark("Three", "https://example.com/three", docs);
    const plan = await a.sync({ deletes: true, planOnly: true });
    const run = await a.sync({ deletes: true });
    expect(plan.pending?.server).toBe(run.created.server + run.updated.server + run.moved.server + run.deleted.server);
    expect(plan.pending?.local).toBe(run.created.local + run.updated.local + run.moved.local + run.deleted.local);
  });
});
