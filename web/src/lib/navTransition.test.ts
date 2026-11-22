import { describe, expect, it } from "vitest";
import { canTransition, decidePopDirection, historyIdx, historyKey, isPlainLeftClick, routeDepth } from "./navTransition";

describe("decidePopDirection", () => {
  it("pops back to a shallower screen", () => {
    expect(decidePopDirection("/settings", "/more")).toBe("back");
    expect(decidePopDirection("/settings/share", "/settings")).toBe("back");
    expect(decidePopDirection("/devices", "/")).toBe("back");
  });

  it("goes forward to a deeper screen", () => {
    expect(decidePopDirection("/more", "/settings")).toBe("forward");
  });

  it("does not animate between peers or the same page", () => {
    expect(decidePopDirection("/bookmarks", "/history")).toBeNull();
    expect(decidePopDirection("/settings", "/settings")).toBeNull();
    expect(decidePopDirection("/devices", "/search")).toBeNull();
  });
});

describe("routeDepth", () => {
  it("ranks tab roots, pushed screens and subpages", () => {
    expect(routeDepth("/")).toBe(0);
    expect(routeDepth("/more/")).toBe(0);
    expect(routeDepth("/devices")).toBe(1);
    expect(routeDepth("/settings/bookmarklet")).toBe(2);
  });
});

describe("canTransition", () => {
  it("needs a phone, the API, a mounted host and no running transition", () => {
    expect(canTransition({ mobile: true, hasApi: true, hasHost: true })).toBe(true);
    expect(canTransition({ mobile: false, hasApi: true, hasHost: true })).toBe(false);
    expect(canTransition({ mobile: true, hasApi: false, hasHost: true })).toBe(false);
    expect(canTransition({ mobile: true, hasApi: true, hasHost: false })).toBe(false);
    expect(canTransition({ mobile: true, hasApi: true, hasHost: true, busy: true })).toBe(false);
  });
});

describe("isPlainLeftClick", () => {
  const base = { button: 0, metaKey: false, altKey: false, ctrlKey: false, shiftKey: false, defaultPrevented: false };
  it("accepts a plain click only", () => {
    expect(isPlainLeftClick(base)).toBe(true);
    expect(isPlainLeftClick({ ...base, metaKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, button: 1 })).toBe(false);
    expect(isPlainLeftClick({ ...base, defaultPrevented: true })).toBe(false);
  });
});

describe("history state readers", () => {
  it("reads react-router's idx and key", () => {
    expect(historyIdx({ usr: null, key: "abc", idx: 4 })).toBe(4);
    expect(historyKey({ key: "abc", idx: 4 })).toBe("abc");
    expect(historyIdx(null)).toBeNull();
    expect(historyKey({ idx: 1 })).toBeNull();
  });
});
