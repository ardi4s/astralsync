import { describe, expect, it } from "vitest";
import { shouldBypass, strategyFor, type RequestInfo } from "./route";

const origin = "https://vault.example";
const req = (over: Partial<RequestInfo> & { path?: string }): RequestInfo => ({
  method: "GET",
  url: origin + (over.path ?? "/"),
  mode: "cors",
  destination: "",
  ...over,
});

describe("service worker routing", () => {
  it("bypasses /api and /v1", () => {
    expect(shouldBypass(req({ path: "/api/auth/me" }), origin)).toBe(true);
    expect(shouldBypass(req({ path: "/v1/bookmarks" }), origin)).toBe(true);
    expect(strategyFor(req({ path: "/api/x", mode: "navigate" }), origin)).toBe("bypass");
  });
  it("bypasses non-GET and cross-origin requests", () => {
    expect(strategyFor(req({ method: "POST", path: "/api/x" }), origin)).toBe("bypass");
    expect(strategyFor(req({ method: "POST", mode: "navigate" }), origin)).toBe("bypass");
    expect(strategyFor(req({ url: "https://other.example/a.js", destination: "script" }), origin)).toBe("bypass");
  });
  it("handles navigations network-first, including /share-target", () => {
    expect(strategyFor(req({ mode: "navigate" }), origin)).toBe("navigate");
    expect(strategyFor(req({ path: "/share-target?url=x", mode: "navigate" }), origin)).toBe("navigate");
  });
  it("caches hashed assets, fonts and images", () => {
    expect(strategyFor(req({ path: "/assets/index-abc.js", destination: "script" }), origin)).toBe("static");
    expect(strategyFor(req({ path: "/assets/a.woff2", destination: "font" }), origin)).toBe("static");
    expect(strategyFor(req({ path: "/favicon.svg", destination: "image" }), origin)).toBe("static");
  });
  it("ignores other same-origin fetches", () => {
    expect(strategyFor(req({ path: "/manifest.webmanifest" }), origin)).toBe("bypass");
  });
});
