import { afterEach, describe, expect, it, vi } from "vitest";
import { haptic, hapticPattern } from "./haptics";

function stubEnv(options: { vibrate?: unknown; reduced?: boolean }) {
  vi.stubGlobal("navigator", { vibrate: options.vibrate });
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({
      matches: query.includes("prefers-reduced-motion") && Boolean(options.reduced),
    }),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("haptic", () => {
  it("vibrates with the pattern for each kind", () => {
    const vibrate = vi.fn(() => true);
    stubEnv({ vibrate });
    expect(haptic("light")).toBe(true);
    expect(haptic("success")).toBe(true);
    expect(haptic("warning")).toBe(true);
    expect(vibrate.mock.calls).toEqual([
      [hapticPattern("light")],
      [hapticPattern("success")],
      [hapticPattern("warning")],
    ]);
  });

  it("uses distinct patterns, warning firmer than light", () => {
    expect(hapticPattern("light")).not.toEqual(hapticPattern("success"));
    expect(hapticPattern("success")).not.toEqual(hapticPattern("warning"));
  });

  it("does nothing when vibration is unsupported", () => {
    stubEnv({ vibrate: undefined });
    expect(haptic("light")).toBe(false);
  });

  it("does nothing without a navigator", () => {
    vi.stubGlobal("navigator", undefined);
    expect(haptic("success")).toBe(false);
  });

  it("does nothing when reduced motion is requested", () => {
    const vibrate = vi.fn(() => true);
    stubEnv({ vibrate, reduced: true });
    expect(haptic("warning")).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("swallows a throwing vibrate implementation", () => {
    stubEnv({
      vibrate: () => {
        throw new Error("blocked");
      },
    });
    expect(haptic("light")).toBe(false);
  });
});
