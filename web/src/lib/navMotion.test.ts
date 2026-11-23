import { describe, expect, it } from "vitest";
import { EASE_NAV } from "./motion";
import { navAnimations, popKeyframes } from "./navMotion";
import { POP_PENDING_MS, consumePendingPop } from "./navTransition";

const on = (dir: Parameters<typeof navAnimations>[0], reduced: boolean, pseudo: string) =>
  navAnimations(dir, reduced).filter((layer) => layer.pseudoElement === pseudo);

describe("push and pop on the view transition layers", () => {
  it("push: old page shifts left 30% and dims, new page slides in from the right", () => {
    const old = on("forward", false, "::view-transition-old(root)");
    expect(old.find((l) => l.name === "transform")?.keyframes).toEqual(["translateX(0)", "translateX(-30%)"]);
    expect(old.find((l) => l.name === "opacity")?.keyframes).toEqual([1, 0.6]);
    const next = on("forward", false, "::view-transition-new(root)");
    expect(next).toEqual([
      { pseudoElement: "::view-transition-new(root)", name: "transform", keyframes: ["translateX(100%)", "translateX(0)"], duration: 300, ease: EASE_NAV },
    ]);
  });

  it("pop reverses the push", () => {
    expect(on("back", false, "::view-transition-old(root)")[0].keyframes).toEqual(["translateX(0)", "translateX(100%)"]);
    expect(on("back", false, "::view-transition-new(root)").map((l) => l.keyframes)).toEqual([
      ["translateX(-30%)", "translateX(0)"],
      [0.6, 1],
    ]);
  });

  it("reduced motion and tab switches only crossfade, 140 ms linear, nothing moves", () => {
    for (const layers of [navAnimations("forward", true), navAnimations("back", true), navAnimations("fade", false)]) {
      expect(layers.every((l) => l.name === "opacity" && l.duration === 140 && l.ease === "linear")).toBe(true);
    }
  });

  it("the navigation bar always crossfades", () => {
    expect(on("forward", false, "::view-transition-new(as-navbar)")[0]).toMatchObject({ name: "opacity", keyframes: [0, 1] });
  });
});

describe("browser back and forward", () => {
  it("slides the entering page in; reduced motion fades it", () => {
    expect(popKeyframes("back", false).keyframes).toEqual({ opacity: [0.6, 1], transform: ["translateX(-30%)", "translateX(0%)"] });
    expect(popKeyframes("forward", false).keyframes).toEqual({ transform: ["translateX(100%)", "translateX(0%)"] });
    expect(popKeyframes("back", true)).toEqual({ keyframes: { opacity: [0, 1] }, duration: 0.14, ease: "linear" });
  });

  it("drops a pop that never committed", () => {
    expect(consumePendingPop()).toBeNull();
    expect(POP_PENDING_MS).toBeGreaterThan(300);
  });
});
