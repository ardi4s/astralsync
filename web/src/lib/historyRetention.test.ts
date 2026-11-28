import { describe, expect, it } from "vitest";
import { retentionLabel, retentionOptions } from "./historyRetention";

describe("history retention choices", () => {
  it("offers 1, 7, 30 and 90 days", () => {
    expect(retentionOptions(30).map((o) => o.label)).toEqual(["1 day", "7 days", "30 days", "90 days"]);
    expect(retentionOptions(undefined).map((o) => o.value)).toEqual(["1", "7", "30", "90"]);
  });

  it("adds the current value, in order, when it is not a preset", () => {
    expect(retentionOptions(60).map((o) => o.value)).toEqual(["1", "7", "30", "60", "90"]);
    expect(retentionOptions(365).map((o) => o.value)).toEqual(["1", "7", "30", "90", "365"]);
  });

  it("says day or days", () => {
    expect(retentionLabel(1)).toBe("1 day");
    expect(retentionLabel(7)).toBe("7 days");
  });
});
