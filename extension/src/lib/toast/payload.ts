import type { SaveResult } from "../save";
import type { ToastPayload } from "./view";

/** Words for a result. The detail line never contains a URL or a title. */
export function payloadFor(result: SaveResult): ToastPayload {
  if (result.status === "saved") return { kind: "saved", title: "Saved", detail: `Added to ${result.folderName}.` };
  if (result.status === "exists") {
    return { kind: "exists", title: "Already saved", detail: `Already in ${result.folderName}. Nothing changed.` };
  }
  return { kind: "failed", title: "Failed", detail: result.message };
}

/** Pages an extension may not script, or that are not web pages at all. */
const STORE_HOSTS = [
  "chromewebstore.google.com",
  "chrome.google.com",
  "addons.mozilla.org",
  "microsoftedge.microsoft.com",
];

/** True when injecting the toast is worth trying. A failed injection still falls back. */
export function injectable(url: string | undefined): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (/\.pdf$/i.test(parsed.pathname)) return false;
  if (STORE_HOSTS.includes(parsed.hostname)) {
    if (parsed.hostname === "chrome.google.com") return !parsed.pathname.startsWith("/webstore");
    if (parsed.hostname === "microsoftedge.microsoft.com") return !parsed.pathname.startsWith("/addons");
    return false;
  }
  return true;
}

/**
 * The toast CSS is written against `:root` like the rest of the token package.
 * In a shadow root the same variables belong on `:host`; the order matters.
 */
export function scopeToHost(css: string): string {
  return css.replaceAll(':root:not([data-theme="light"])', ":host").replaceAll(":root", ":host");
}

export type ShowPath = "inject" | "popup" | "tooltip";
