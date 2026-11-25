import { describe, expect, it } from "vitest";
import { groupByDay } from "./dayGroups";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const now = new Date(2026, 10, 24, 15);

describe("groupByDay", () => {
  it("names today and yesterday and dates the rest, keeping the order", () => {
    const rows = [
      { id: "a", at: at(2026, 11, 24, 14) },
      { id: "b", at: at(2026, 11, 24, 9) },
      { id: "c", at: at(2026, 11, 23, 21) },
      { id: "d", at: at(2026, 11, 20, 8) },
    ];
    const groups = groupByDay(rows, (row) => row.at, now);
    expect(groups.map((g) => g.label)).toEqual(["Today", "Yesterday", "Fri, Nov 20"]);
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([["a", "b"], ["c"], ["d"]]);
  });

  it("puts an unreadable date under Earlier instead of dropping the row", () => {
    const groups = groupByDay([{ at: "nope" }], (row) => row.at, now);
    expect(groups).toEqual([{ key: "unknown", label: "Earlier", items: [{ at: "nope" }] }]);
  });

  it("returns nothing for an empty list", () => {
    expect(groupByDay([], () => "", now)).toEqual([]);
  });
});
