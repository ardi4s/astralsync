import { describe, expect, it } from "vitest";
import { syncBookmarks } from "./sync/engine";
import { MemoryStateStore } from "./sync/state";
import { FakeLocal } from "./sync/testing/fakeLocal";
import { FakeServer } from "./sync/testing/fakeServer";
import { HttpError } from "./sync/serverApi";
import { append, entryFromReport, errorKind, ignoredSummary } from "./syncLog";

describe("sync log", () => {
  it("keeps counts only: no title or address from a real run reaches an entry", async () => {
    const server = new FakeServer();
    server.addBookmark("Secret vault title", "https://secret-vault.example/path");
    const local = new FakeLocal();
    const store = new MemoryStateStore();
    await syncBookmarks({ local, server: server.api("a"), store }, { deletes: true });
    local.addBookmark("Secret browser title", "https://secret-browser.example/x", local.find("Stash"));
    local.addBookmark("Script", "javascript:alert('secret')");
    const planned = await syncBookmarks({ local, server: server.api("a"), store }, { deletes: true, planOnly: true });
    const report = await syncBookmarks({ local, server: server.api("a"), store }, { deletes: true });

    for (const value of [entryFromReport(report, new Date()), entryFromReport(planned, new Date())]) {
      const text = JSON.stringify(value);
      expect(text).not.toMatch(/secret|example|javascript|https?:/i);
    }
    expect(entryFromReport(report, new Date())).toMatchObject({ outcome: "synced", changes: { vault: 1 }, ignored: 1 });
    expect(entryFromReport(planned, new Date())).toMatchObject({ outcome: "planned", pending: { vault: 1, browser: 0 } });
  });

  it("names an error by kind, not by message", () => {
    expect(errorKind(new HttpError(503, "", "https://vault.example/api failed"))).toBe("http-503");
    expect(errorKind(new TypeError("Failed to fetch https://vault.example"))).toBe("network");
    expect(errorKind({ name: "<script>" })).toBe("unknown");
    expect(errorKind("text")).toBe("unknown");
  });

  it("keeps the newest entries only", () => {
    let log = [] as ReturnType<typeof append>;
    for (let i = 0; i < 12; i++) log = append(log, { at: String(i), outcome: "synced" }, 10);
    expect(log.map((entry) => entry.at)).toEqual(["2", "3", "4", "5", "6", "7", "8", "9", "10", "11"]);
  });

  it("summarises ignored items by reason", () => {
    expect(
      ignoredSummary([{ reason: "unsupported-url" }, { reason: "separator" }, { reason: "unsupported-url" }]).map(
        (line) => `${line.count} ${line.reason}`,
      ),
    ).toEqual(["2 unsupported-url", "1 separator"]);
  });
});
