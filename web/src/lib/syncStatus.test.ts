import { describe, expect, it } from "vitest";
import { summarizeSync } from "./syncStatus";
import type { Device } from "./types";

const device = (over: Partial<Device>): Device => ({
  id: "d1",
  name: "Chrome on macOS",
  browser: "chrome",
  platform: "macos",
  lastSeenAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  online: true,
  capabilities: [],
  ...over,
});

describe("summarizeSync", () => {
  it("says so when nothing is paired", () => {
    expect(summarizeSync([], null)).toEqual({ tone: "none", label: "", detail: "No browser paired yet" });
  });

  it("is live with the most recently seen online browser", () => {
    const old = device({ id: "a", name: "Firefox on Linux", lastSeenAt: new Date(Date.now() - 3_600_000).toISOString() });
    const summary = summarizeSync([old, device({})], null);
    expect(summary.tone).toBe("live");
    expect(summary.label).toBe("Synced");
    expect(summary.detail).toMatch(/^Chrome on macOS · /);
  });

  it("uses the last sync time when there is one", () => {
    const summary = summarizeSync([device({})], new Date(Date.now() - 5 * 60_000).toISOString());
    expect(summary.detail).toBe("Chrome on macOS · 5 minutes ago");
  });

  it("is idle with the latest browser when none is online", () => {
    const summary = summarizeSync(
      [
        device({ id: "a", online: false, name: "Firefox on Linux", lastSeenAt: new Date(Date.now() - 7_200_000).toISOString() }),
        device({ id: "b", online: false, name: "Chrome on macOS", lastSeenAt: new Date(Date.now() - 3_600_000).toISOString() }),
      ],
      null,
    );
    expect(summary.tone).toBe("idle");
    expect(summary.label).toBe("Offline");
    expect(summary.detail).toBe("Chrome on macOS · 1 hour ago");
  });
});
