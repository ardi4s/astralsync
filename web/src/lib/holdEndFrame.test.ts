import { describe, expect, it } from "vitest";
import { holdEndFrame } from "./holdEndFrame";

describe("holdEndFrame", () => {
  it("holds the rest pose with a finished, filled animation", () => {
    const calls: unknown[][] = [];
    const element = { isConnected: true, animate: (...args: unknown[]) => calls.push(args) } as unknown as Element;
    holdEndFrame(element);
    expect(calls).toHaveLength(1);
    const [frames, options] = calls[0] as [Keyframe[], KeyframeAnimationOptions];
    expect(frames.at(-1)).toEqual({ transform: "translate(0px, 0px)", opacity: 1 });
    expect(options.fill).toBe("forwards");
  });

  it("ignores detached elements and missing Web Animations", () => {
    expect(() => holdEndFrame(null)).not.toThrow();
    const calls: unknown[] = [];
    holdEndFrame({ isConnected: false, animate: () => calls.push(1) } as unknown as Element);
    expect(calls).toHaveLength(0);
  });
});
