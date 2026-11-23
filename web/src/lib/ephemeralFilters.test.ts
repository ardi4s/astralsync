import { describe, expect, it } from "vitest";
import { deviceChips, filterHistory, filterTabs, parseTimeRange, rangeStart } from "./ephemeralFilters";

const now = new Date("2026-11-23T12:00:00");
const day = 24 * 60 * 60 * 1000;
const at = (msAgo: number) => new Date(now.getTime() - msAgo).toISOString();

const history = [
  { id: "1", title: "GitHub", url: "https://github.com", deviceId: "mac", deviceName: "Chrome on macOS", visitedAt: at(60_000) },
  { id: "2", title: "Go by Example", url: "https://gobyexample.com", deviceId: "mac", deviceName: "Chrome on macOS", visitedAt: at(3 * day) },
  { id: "3", title: "MDN", url: "https://developer.mozilla.org", deviceId: "fx", deviceName: "Firefox on Linux", visitedAt: at(20 * day) },
  { id: "4", title: "Old", url: "https://old.example", deviceId: "fx", deviceName: "Firefox on Linux", visitedAt: at(90 * day) },
];

describe("deviceChips", () => {
  it("counts rows per device, most first", () => {
    expect(deviceChips([...history, { ...history[2], id: "5" }])).toEqual([
      { id: "fx", name: "Firefox on Linux", count: 3 },
      { id: "mac", name: "Chrome on macOS", count: 2 },
    ]);
    expect(deviceChips([])).toEqual([]);
  });
});

describe("time range", () => {
  it("parses unknown values as all time", () => {
    expect(parseTimeRange("7d")).toBe("7d");
    expect(parseTimeRange("bogus")).toBe("all");
    expect(parseTimeRange(null)).toBe("all");
  });

  it("starts today at local midnight", () => {
    expect(new Date(rangeStart("today", now)!).getHours()).toBe(0);
    expect(rangeStart("all", now)).toBeNull();
  });
});

describe("filterHistory", () => {
  const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

  it("filters by range", () => {
    expect(ids(filterHistory(history, { range: "today", now }))).toEqual(["1"]);
    expect(ids(filterHistory(history, { range: "7d", now }))).toEqual(["1", "2"]);
    expect(ids(filterHistory(history, { range: "30d", now }))).toEqual(["1", "2", "3"]);
    expect(ids(filterHistory(history, { now }))).toEqual(["1", "2", "3", "4"]);
  });

  it("combines device, range and text", () => {
    expect(ids(filterHistory(history, { device: "fx", now }))).toEqual(["3", "4"]);
    expect(ids(filterHistory(history, { device: "fx", range: "30d", now }))).toEqual(["3"]);
    expect(ids(filterHistory(history, { query: "go", device: "mac", now }))).toEqual(["2"]);
    expect(ids(filterHistory(history, { query: "linux", now }))).toEqual(["3", "4"]);
  });
});

describe("filterTabs", () => {
  const tabs = [
    { id: "a", title: "Docs", url: "https://a.example", deviceId: "mac", deviceName: "Chrome", active: true },
    { id: "b", title: "Mail", url: "https://b.example", deviceId: "mac", deviceName: "Chrome", active: false },
    { id: "c", title: "News", url: "https://c.example", deviceId: "fx", deviceName: "Firefox", active: true },
  ];

  it("filters by device, active flag and text", () => {
    expect(filterTabs(tabs, { activeOnly: true }).map((t) => t.id)).toEqual(["a", "c"]);
    expect(filterTabs(tabs, { device: "mac", activeOnly: true }).map((t) => t.id)).toEqual(["a"]);
    expect(filterTabs(tabs, { query: "mail" }).map((t) => t.id)).toEqual(["b"]);
    expect(filterTabs(tabs).map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});
