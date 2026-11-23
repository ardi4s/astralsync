/**
 * URL helpers for bookmark sync. The server decides what counts as the same
 * bookmark, so normalization here mirrors `model.NormalizeURL` in the Go server:
 * lowercase scheme and host, no default port, no fragment, an empty path is "/",
 * and a trailing slash is dropped from any other path.
 */

const MAX_URL_LENGTH = 8192;

/** Only http(s) links are synced; the server rejects everything else. */
export function isSyncableUrl(raw: string | undefined): raw is string {
  if (!raw || raw.length > MAX_URL_LENGTH) return false;
  try {
    const url = new URL(raw);
    return (url.protocol === "http:" || url.protocol === "https:") && url.host !== "";
  } catch {
    return false;
  }
}

export function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw.trim());
    url.hash = "";
    if (url.pathname !== "/") url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.toString();
  } catch {
    return raw.trim();
  }
}
