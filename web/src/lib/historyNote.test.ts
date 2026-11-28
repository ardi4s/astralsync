import { describe, expect, it } from "vitest";
import { historyNote } from "./historyNote";

describe("historyNote", () => {
  it("says how much of the vault is shown, only when it is not all of it", () => {
    expect(historyNote(500, 688)).toBe("Showing the latest 500 of 688 visits.");
    expect(historyNote(688, 688)).toBeNull();
    expect(historyNote(40, 40)).toBeNull();
    expect(historyNote(0, undefined)).toBeNull();
  });
});
