import { describe, expect, it } from "vitest";
import { merge3 } from "./merge";
import { forest, item, show } from "./builders";

const none = new Set<string>();

function run(cache: ReturnType<typeof forest>, local: ReturnType<typeof forest>, server: ReturnType<typeof forest>, applyDeletes = true, frozen = none) {
  return merge3({ cache, local, server, frozen, applyDeletes });
}

const base = () =>
  forest([
    { f: "stash", sys: "stash", kids: [{ b: "a" }, { b: "b" }] },
    { f: "docs", kids: [{ b: "c" }] },
  ]);

describe("merge3", () => {
  it("changes nothing when nothing changed", () => {
    const result = run(base(), base(), base());
    expect(show(result.merged)).toBe(show(base()));
    expect([...result.deleteLocal, ...result.deleteOnServer, ...result.held]).toEqual([]);
  });

  it("takes a new item from the browser", () => {
    const local = base();
    local.add({ id: "L:new", kind: "bookmark", parent: "docs", title: "New", url: "https://example.com/new", version: 0, system: "" });
    const { merged } = run(base(), local, base());
    expect(show(merged)).toBe("stash[a,b],docs[c,L:new]");
  });

  it("takes a new item from the vault", () => {
    const server = base();
    server.add({ id: "s-new", kind: "bookmark", parent: "stash", title: "S", url: "https://example.com/s", version: 1, system: "" }, 0);
    const { merged } = run(base(), base(), server);
    expect(show(merged)).toBe("stash[s-new,a,b],docs[c]");
  });

  it("keeps a browser addition in the middle where it was added", () => {
    const local = base();
    local.add({ id: "L:mid", kind: "bookmark", parent: "stash", title: "Mid", url: "https://example.com/mid", version: 0, system: "" }, 1);
    expect(show(run(base(), local, base()).merged)).toBe("stash[a,L:mid,b],docs[c]");
  });

  it("applies a rename made on one side", () => {
    const local = base();
    item(local, "a").title = "Renamed here";
    expect(item(run(base(), local, base()).merged, "a").title).toBe("Renamed here");

    const server = base();
    item(server, "a").title = "Renamed there";
    expect(item(run(base(), base(), server).merged, "a").title).toBe("Renamed there");
  });

  it("lets the vault win when both sides renamed", () => {
    const local = base();
    const server = base();
    item(local, "a").title = "mine";
    item(server, "a").title = "theirs";
    expect(item(run(base(), local, server).merged, "a").title).toBe("theirs");
  });

  it("keeps a browser edit on a field the vault did not change", () => {
    const local = base();
    const server = base();
    item(local, "a").title = "mine";
    item(server, "a").url = "https://example.com/other";
    const a = item(run(base(), local, server).merged, "a");
    expect([a.title, a.url]).toEqual(["mine", "https://example.com/other"]);
  });

  it("follows a move made on one side", () => {
    const local = base();
    local.order.set("stash", ["b"]);
    local.order.set("docs", ["c", "a"]);
    item(local, "a").parent = "docs";
    expect(show(run(base(), local, base()).merged)).toBe("stash[b],docs[c,a]");
  });

  it("follows a reorder made in the browser", () => {
    const local = base();
    local.order.set("stash", ["b", "a"]);
    expect(show(run(base(), local, base()).merged)).toBe("stash[b,a],docs[c]");
  });

  it("lets the vault order win when both reordered", () => {
    const local = base();
    const server = base();
    local.order.set("stash", ["b", "a"]);
    server.order.set("stash", ["a", "b"]);
    // server unchanged here, so make it differ from the cache with an addition
    server.add({ id: "x", kind: "bookmark", parent: "stash", title: "x", url: "https://example.com/x", version: 1, system: "" });
    expect(show(run(base(), local, server).merged)).toBe("stash[a,b,x],docs[c]");
  });

  describe("deletions", () => {
    it("deletes on the vault what was deleted in the browser", () => {
      const local = base();
      local.items.delete("a");
      local.order.set("stash", ["b"]);
      const result = run(base(), local, base());
      expect([...result.deleteOnServer]).toEqual(["a"]);
      expect(result.merged.has("a")).toBe(false);
    });

    it("deletes in the browser what was deleted in the vault", () => {
      const server = base();
      server.items.delete("c");
      server.order.set("docs", []);
      const result = run(base(), base(), server);
      expect([...result.deleteLocal]).toEqual(["c"]);
      expect(result.merged.has("c")).toBe(false);
    });

    it("holds deletions back when they are switched off", () => {
      const local = base();
      local.items.delete("a");
      local.order.set("stash", ["b"]);
      const result = run(base(), local, base(), false);
      expect([...result.held]).toEqual(["a"]);
      expect(result.deleteOnServer.size).toBe(0);
      // Held items are left out of the merge so neither side recreates them.
      expect(result.merged.has("a")).toBe(false);
    });

    it("lets an edit in the vault beat a delete in the browser", () => {
      const local = base();
      local.items.delete("a");
      local.order.set("stash", ["b"]);
      const server = base();
      item(server, "a").title = "edited elsewhere";
      const result = run(base(), local, server);
      expect(result.deleteOnServer.size).toBe(0);
      expect(item(result.merged, "a").title).toBe("edited elsewhere");
    });

    it("treats a version bump as an edit even when title and url match", () => {
      const local = base();
      local.items.delete("a");
      local.order.set("stash", ["b"]);
      const server = base();
      item(server, "a").version = 5; // tags or notes changed in the dashboard
      expect(run(base(), local, server).deleteOnServer.size).toBe(0);
    });

    it("lets an edit in the browser beat a delete in the vault", () => {
      const server = base();
      server.items.delete("a");
      server.order.set("stash", ["b"]);
      const local = base();
      item(local, "a").title = "edited here";
      const result = run(base(), local, server);
      expect(result.deleteLocal.size).toBe(0);
      expect(item(result.merged, "a").title).toBe("edited here");
    });

    it("keeps a folder whose contents survive a delete elsewhere", () => {
      // The browser deleted folder docs; the vault added a bookmark inside it.
      const local = base();
      local.items.delete("docs");
      local.items.delete("c");
      local.order.delete("docs");
      local.order.set(null, ["stash"]);
      const server = base();
      server.add({ id: "fresh", kind: "bookmark", parent: "docs", title: "Fresh", url: "https://example.com/fresh", version: 1, system: "" });
      const result = run(base(), local, server);
      expect(result.deleteOnServer.has("docs")).toBe(false);
      expect(result.merged.has("docs")).toBe(true);
      expect(result.merged.has("fresh")).toBe(true);
      expect(result.deleteOnServer.has("c")).toBe(true);
    });

    it("deletes a folder together with everything in it", () => {
      const local = base();
      local.items.delete("docs");
      local.items.delete("c");
      local.order.delete("docs");
      local.order.set(null, ["stash"]);
      const result = run(base(), local, base());
      expect([...result.deleteOnServer].sort()).toEqual(["c", "docs"]);
    });

    it("forgets an item both sides deleted", () => {
      const local = base();
      const server = base();
      for (const f of [local, server]) {
        f.items.delete("a");
        f.order.set("stash", ["b"]);
      }
      const result = run(base(), local, server);
      expect(result.merged.has("a")).toBe(false);
      expect(result.deleteLocal.size + result.deleteOnServer.size).toBe(0);
    });

    it("leaves frozen (ignored) items alone", () => {
      const local = base();
      local.items.delete("a"); // ignored locally, so absent from the local forest
      local.order.set("stash", ["b"]);
      const result = run(base(), local, base(), true, new Set(["a"]));
      expect(result.deleteOnServer.size).toBe(0);
      expect(result.merged.has("a")).toBe(false);
    });
  });

  it("never changes a system folder from the browser", () => {
    const local = base();
    item(local, "stash").title = "My stash";
    expect(item(run(base(), local, base()).merged, "stash").title).toBe("stash");
  });

  it("breaks a loop made by moves on both sides", () => {
    const cache = forest([{ f: "x", kids: [{ f: "y" }] }]);
    // Browser: y becomes the top folder and x goes inside it.
    const local = forest([{ f: "y", kids: [{ f: "x" }] }]);
    const server = forest([{ f: "x", kids: [{ f: "y" }] }]);
    const { merged } = run(cache, local, server);
    for (const id of ["x", "y"]) {
      const seen = new Set<string>();
      let cur: string | null = id;
      while (cur !== null) {
        expect(seen.has(cur)).toBe(false);
        seen.add(cur);
        cur = merged.get(cur)?.parent ?? null;
      }
    }
  });

  it("places a bookmark whose parent disappeared into Stash", () => {
    const server = base();
    server.add({ id: "orphan", kind: "bookmark", parent: "ghost", title: "O", url: "https://example.com/o", version: 1, system: "" });
    expect(item(run(base(), base(), server).merged, "orphan").parent).toBe("stash");
  });

  it("adopts both sides equally on a first run with the vault winning conflicts", () => {
    const local = forest([{ f: "stash", sys: "stash", kids: [{ b: "a", t: "local title" }] }]);
    const server = forest([{ f: "stash", sys: "stash", kids: [{ b: "a", t: "server title" }] }]);
    const { merged } = run(forest([]), local, server);
    expect(item(merged, "a").title).toBe("server title");
  });
});
