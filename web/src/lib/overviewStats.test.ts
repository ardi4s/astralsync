import { describe, expect, it } from "vitest";
import { bookmarksNote, browsersNote, historyNote, tabsNote } from "./overviewStats";
import type { ActiveTab, Device } from "./types";

const device = (over: Partial<Device>): Device => ({
  id: "d1",
  name: "Chrome on macOS",
  browser: "chrome",
  platform: "macos",
  lastSeenAt: null,
  online: true,
  capabilities: [],
  ...over,
});
const tab = (deviceId: string): ActiveTab => ({
  id: deviceId + Math.random(), url: "https://a.test/", title: "A", deviceId, deviceName: deviceId, lastSeenAt: "", active: false, bookmarked: false,
});

describe("overview notes", () => {
  it("say nothing while loading", () => {
    expect(bookmarksNote(undefined)).toBeUndefined();
    expect(historyNote(undefined, undefined)).toBeUndefined();
    expect(tabsNote(undefined)).toBeUndefined();
    expect(browsersNote(undefined)).toBeUndefined();
  });

  it("count the Stash and name an empty one", () => {
    expect(bookmarksNote(56)).toEqual({ text: "56 in Stash" });
    expect(bookmarksNote(0)).toEqual({ text: "Stash is empty" });
  });

  it("date the newest visit, or say there is none", () => {
    expect(historyNote(new Date(Date.now() - 2 * 60_000).toISOString(), 10)?.text).toMatch(/^Latest /);
    expect(historyNote(undefined, 0)).toEqual({ text: "No visits yet" });
  });

  it("count the browsers the tabs come from", () => {
    expect(tabsNote([])).toEqual({ text: "None open" });
    expect(tabsNote([tab("a"), tab("a"), tab("b")])).toEqual({ text: "From 2 browsers" });
    expect(tabsNote([tab("a")])).toEqual({ text: "From 1 browser" });
  });

  it("report attention before online before none", () => {
    expect(browsersNote([])).toEqual({ text: "None paired" });
    expect(browsersNote([device({}), device({ id: "d2" })])).toEqual({ text: "2 online", tone: "live" });
    expect(browsersNote([device({ online: false })])).toEqual({ text: "None online" });
    const review = device({ sync: { strategy: "merge", notifyOnly: false, pending: 0, ignored: 0, needsReview: true, reportedAt: "" } });
    expect(browsersNote([review, device({ id: "d2" })])).toEqual({ text: "1 needs attention", tone: "attention" });
  });
});
