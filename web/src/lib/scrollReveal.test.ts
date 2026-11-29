// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { REVEAL_SHIFT, startScrollReveal, startsBelowFold } from "./scrollReveal";

describe("startsBelowFold", () => {
  it("is true only from the bottom edge of the viewport down", () => {
    expect(startsBelowFold(900, 800)).toBe(true);
    expect(startsBelowFold(800, 800)).toBe(true);
    expect(startsBelowFold(799, 800)).toBe(false);
    expect(startsBelowFold(-40, 800)).toBe(false);
  });
});

describe("startScrollReveal", () => {
  it("does nothing without IntersectionObserver and never hides content", () => {
    const root = document.createElement("div");
    root.innerHTML = '<section data-reveal=""></section>';
    document.body.append(root);
    const stop = startScrollReveal(root);
    expect((root.firstElementChild as HTMLElement).style.opacity).toBe("");
    stop();
    root.remove();
  });

  it("reveals pending elements when stopped, so a route change never leaves one hidden", () => {
    const observed: Element[] = [];
    class FakeObserver {
      observe(element: Element) {
        observed.push(element);
      }
      unobserve() {}
      disconnect() {}
    }
    const original = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = FakeObserver as never;
    const root = document.createElement("div");
    root.innerHTML = '<section data-reveal=""></section>';
    document.body.append(root);
    const section = root.firstElementChild as HTMLElement;
    // jsdom lays nothing out: every top is 0, so pretend the section is far below the fold.
    section.getBoundingClientRect = () => ({ top: 5000 }) as DOMRect;
    const stop = startScrollReveal(root);
    expect(section.style.opacity).toBe("0");
    expect(section.style.transform).toBe(`translateY(${REVEAL_SHIFT}px)`);
    expect(observed).toContain(section);
    stop();
    expect(section.style.opacity).toBe("");
    expect(section.style.transform).toBe("");
    globalThis.IntersectionObserver = original;
    root.remove();
  });
});
