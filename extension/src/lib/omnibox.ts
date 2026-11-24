import { getConfig, normalizeServerUrl, type ExtensionConfig } from "./config";
import { findSaved } from "./saved";
import { isSyncableUrl } from "./sync/url";
import { vaultFetch } from "./vault";

export const KEYWORD = "as";
export const SUGGESTION_LIMIT = 5;

export type Suggestion = { content: string; description: string };

type Found = { title: string; url: string };

/** Chrome reads suggestion text as XML, so the five predefined entities must be escaped. */
export function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** Wraps each occurrence of a search word in `<match>`, escaping the rest. Words are matched case-insensitively. */
export function highlight(text: string, query: string): string {
  const words = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (words.length === 0) return escapeXml(text);
  const lower = text.toLowerCase();
  let out = "";
  let at = 0;
  while (at < text.length) {
    const hit = words.find((word) => lower.startsWith(word, at));
    if (hit) {
      out += `<match>${escapeXml(text.slice(at, at + hit.length))}</match>`;
      at += hit.length;
    } else {
      out += escapeXml(text[at]!);
      at += 1;
    }
  }
  return out;
}

function shortUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

/**
 * Up to five suggestions. `markup` is true for Chrome and Edge, which style the
 * dropdown from `<match>`, `<dim>` and `<url>`; Firefox shows plain text.
 */
export function suggestionsFrom(found: Found[], query: string, markup: boolean): Suggestion[] {
  return found.slice(0, SUGGESTION_LIMIT).map((item) => {
    const title = item.title.trim() || shortUrl(item.url);
    const host = shortUrl(item.url);
    return {
      content: item.url,
      description: markup
        ? `${highlight(title, query)} <dim>-</dim> <url>${escapeXml(host)}</url>`
        : `${title} - ${host}`,
    };
  });
}

export function searchUrl(config: ExtensionConfig, text: string): string {
  const base = normalizeServerUrl(config.serverUrl);
  const query = text.trim();
  return query ? `${base}/search?q=${encodeURIComponent(query)}` : `${base}/`;
}

export async function searchBookmarks(
  text: string,
  deps: { config?: ExtensionConfig; fetchImpl?: typeof fetch } = {},
): Promise<Found[]> {
  const query = text.trim();
  if (!query) return [];
  try {
    const config = deps.config ?? (await getConfig());
    const reply = await vaultFetch<{ bookmarks: Found[] }>(
      config,
      `/api/bookmarks?q=${encodeURIComponent(query)}`,
      {},
      deps.fetchImpl,
    );
    return reply.bookmarks.slice(0, SUGGESTION_LIMIT);
  } catch {
    return [];
  }
}

export type Disposition = "currentTab" | "newForegroundTab" | "newBackgroundTab";

/**
 * What Enter should open. A chosen suggestion arrives as its address; it is
 * opened only if the vault really holds that address, so typing a web address
 * after the keyword searches for it instead of navigating there.
 */
export async function destinationFor(
  text: string,
  config: ExtensionConfig,
  known: Set<string>,
  fetchImpl?: typeof fetch,
): Promise<string> {
  const typed = text.trim();
  if (isSyncableUrl(typed) && (known.has(typed) || (await findSaved(typed, { config, fetchImpl })))) return typed;
  return searchUrl(config, typed);
}
