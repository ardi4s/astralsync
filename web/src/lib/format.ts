const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

const DIVISIONS: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
  { amount: 60, unit: "second" },
  { amount: 60, unit: "minute" },
  { amount: 24, unit: "hour" },
  { amount: 7, unit: "day" },
  { amount: 4.34524, unit: "week" },
  { amount: 12, unit: "month" },
  { amount: Number.POSITIVE_INFINITY, unit: "year" },
];

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";

  let duration = (date.getTime() - Date.now()) / 1000;
  for (const division of DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return relativeTime.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }
  return "Unknown";
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/** "2:14 PM": the time of day, for rows already grouped under a day. */
export function formatClock(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(date);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en").format(value);
}

export function hostname(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}

/** First letter of a site's host, upper case: the stand-in for a missing favicon or cover. */
export function hostInitial(value: string): string {
  const host = hostname(value).replace(/^www\./, "");
  return host.charAt(0).toUpperCase() || "?";
}

/** True for an IPv4 or IPv6 host ("192.168.1.2"): it has no name to take a letter from. */
export function isIpHost(value: string): boolean {
  const host = hostname(value);
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

export function pathname(value: string): string {
  try {
    const url = new URL(value);
    return `${url.pathname}${url.search}` === "/" ? "" : `${url.pathname}${url.search}`;
  } catch {
    return "";
  }
}

/**
 * Chrome Android can pass a shared link in `url`, in `text`, or in both.
 * This accepts only HTTP(S) URLs and strips punctuation captured with prose.
 */
export function extractSharedUrl(
  urlParam: string | null | undefined,
  textParam: string | null | undefined,
): string | null {
  const direct = normalizeHttpUrl(urlParam ?? "");
  if (direct) return direct;

  if (!textParam) return null;
  const matches = textParam.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  for (const match of matches) {
    const candidate = normalizeHttpUrl(match);
    if (candidate) return candidate;
  }
  return null;
}

export function normalizeHttpUrl(raw: string): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!/^https?:\/\//i.test(candidate)) return null;
  candidate = candidate.replace(/[),.;!?]+$/g, "");

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

export function titleFromShare(
  titleParam: string | null | undefined,
  textParam: string | null | undefined,
  url: string,
): string {
  const cleaned = (titleParam ?? textParam ?? "")
    .replace(/https?:\/\/[^\s<>"']+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned) return cleaned.slice(0, 200);
  return hostname(url);
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "The request failed and the server gave no reason. Check your connection and try again.";
}

/** One line about a browser's bookmark sync, for the Devices page. */
export function deviceSyncSummary(sync: import("./types").DeviceSync | undefined): string {
  if (!sync) return "";
  const strategy = { merge: "Two-way", upload: "Sends only", download: "Receives only" }[sync.strategy];
  const parts = [sync.notifyOnly ? `${strategy}, asks first` : strategy];
  if (sync.needsReview) parts.push("needs review: open the extension to apply or cancel");
  else if (sync.pending > 0) parts.push(`${sync.pending} change${sync.pending === 1 ? "" : "s"} waiting`);
  if (sync.ignored > 0) parts.push(`${sync.ignored} skipped on purpose (see the extension's Sync tab)`);
  return parts.join(" · ");
}
