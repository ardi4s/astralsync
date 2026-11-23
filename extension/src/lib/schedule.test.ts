import { describe, expect, it } from "vitest";
import { MAX_DELAY_MS, NO_BACKOFF, afterRun, retryDelay, shouldRun } from "./schedule";

describe("retryDelay", () => {
  it("doubles from a minute and stops at an hour", () => {
    expect([0, 1, 2, 3, 4, 6, 7, 20].map(retryDelay)).toEqual([
      0, 60_000, 120_000, 240_000, 480_000, 1_920_000, 3_600_000, MAX_DELAY_MS,
    ]);
  });
});

describe("afterRun and shouldRun", () => {
  it("waits longer after each failure and resets on success", () => {
    let backoff = NO_BACKOFF;
    backoff = afterRun(backoff, false, 0);
    expect(backoff).toMatchObject({ failures: 1, nextAt: 60_000 });
    expect(shouldRun(backoff, "alarm", 30_000, true)).toBe(false);
    expect(shouldRun(backoff, "alarm", 60_000, true)).toBe(true);
    backoff = afterRun(backoff, false, 60_000);
    expect(backoff).toMatchObject({ failures: 2, nextAt: 180_000 });
    backoff = afterRun(backoff, true, 200_000);
    expect(backoff).toMatchObject({ failures: 0, nextAt: 0 });
    expect(shouldRun(backoff, "event", 200_001, true)).toBe(true);
  });

  it("lets the owner and a returning connection skip the wait", () => {
    const backoff = afterRun(afterRun(NO_BACKOFF, false, 0), false, 0);
    expect(shouldRun(backoff, "manual", 1, false)).toBe(true);
    expect(shouldRun(backoff, "online", 1, true)).toBe(true);
    expect(shouldRun({ ...backoff, wasOnline: false }, "alarm", 1, true)).toBe(true);
  });

  it("does not try while offline", () => {
    expect(shouldRun(NO_BACKOFF, "alarm", 0, false)).toBe(false);
    expect(shouldRun(NO_BACKOFF, "event", 0, false)).toBe(false);
  });
});
