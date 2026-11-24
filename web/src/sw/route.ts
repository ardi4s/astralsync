// Routing decision of the service worker, kept free of worker globals so it
// can be unit tested. Rules are those of the former public/sw.js.

export type RequestInfo = {
  method: string;
  url: string;
  mode: string;
  destination: string;
};

export type Strategy = "bypass" | "navigate" | "static";

const STATIC_DESTINATIONS = ["style", "script", "font", "image"];

/** API calls and cross-origin or non-GET requests are never touched. */
export function shouldBypass(request: RequestInfo, origin: string): boolean {
  if (request.method !== "GET") return true;
  const url = new URL(request.url);
  if (url.origin !== origin) return true;
  return url.pathname.startsWith("/api/") || url.pathname.startsWith("/v1/");
}

export function strategyFor(request: RequestInfo, origin: string): Strategy {
  if (shouldBypass(request, origin)) return "bypass";
  if (request.mode === "navigate") return "navigate";
  if (STATIC_DESTINATIONS.includes(request.destination)) return "static";
  return "bypass";
}
