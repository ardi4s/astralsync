import { describe, expect, it } from "vitest";
import { deviceStatus, summarizeFleet, summarizeSync } from "./syncStatus";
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
    expect(summary.label).toBe("Last sync");
    expect(summary.detail).toBe("Chrome on macOS · 1 hour ago");
  });
});

describe("summarizeFleet", () => {
  const sync = { strategy: "merge" as const, notifyOnly: false, pending: 0, ignored: 0, needsReview: false, reportedAt: "" };
  it("says so when nothing is paired", () => {
    expect(summarizeFleet([], null)).toEqual({ tone: "none", text: "No browser paired" });
  });
  it("puts review before everything else", () => {
    const text = summarizeFleet([device({ sync: { ...sync, needsReview: true, pending: 4 } })], null);
    expect(text).toEqual({ tone: "attention", text: "1 browser needs review" });
  });
  it("counts waiting changes across browsers", () => {
    const out = summarizeFleet([device({ sync: { ...sync, pending: 2 } }), device({ id: "b", sync: { ...sync, pending: 1 } })], null);
    expect(out.text).toBe("3 changes waiting");
  });
  it("is live with the sync time while a browser is online", () => {
    const out = summarizeFleet([device({})], new Date(Date.now() - 5 * 60_000).toISOString());
    expect(out).toEqual({ tone: "live", text: "Synced · 5 minutes ago" });
  });
  it("shows the last sync, not a health claim, when every browser is offline", () => {
    const out = summarizeFleet([device({ online: false, lastSeenAt: new Date(Date.now() - 3_600_000).toISOString() })], null);
    expect(out).toEqual({ tone: "idle", text: "Last sync 1 hour ago" });
  });
});

describe("deviceStatus", () => {
  const sync = { strategy: "merge" as const, notifyOnly: false, pending: 0, ignored: 0, needsReview: false, reportedAt: "" };

  it("puts review before waiting changes before online", () => {
    expect(deviceStatus(device({ sync: { ...sync, needsReview: true, pending: 3 } }))).toEqual({ tone: "attention", label: "Needs review" });
    expect(deviceStatus(device({ sync: { ...sync, pending: 1 } }))).toEqual({ tone: "attention", label: "1 change waiting" });
    expect(deviceStatus(device({ sync: { ...sync, pending: 4 } })).label).toBe("4 changes waiting");
  });

  it("falls back to online or offline, also before a browser has reported", () => {
    expect(deviceStatus(device({}))).toEqual({ tone: "live", label: "Online" });
    expect(deviceStatus(device({ online: false }))).toEqual({ tone: "idle", label: "Offline" });
  });
});
