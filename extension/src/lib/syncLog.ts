import type { SyncReport } from "./sync/engine";
import type { IgnoreReason } from "./sync/scan";

/**
 * A short history of sync runs, kept in the browser for troubleshooting.
 *
 * Entries are built only from counts, error kinds and the browser's own opaque
 * item IDs. No title, URL, token or tree content ever goes in, so the log can be
 * shown or copied without exposing what is bookmarked.
 */

export type LogEntry = {
  at: string;
  outcome: "synced" | "planned" | "review" | "paused" | "failed";
  /** Changes made, per side: vault and browser. */
  changes?: { vault: number; browser: number };
  pending?: { vault: number; browser: number };
  conflicts?: number;
  ignored?: number;
  /** Error kind, never its message: "network", "http-500", "failsafe", ... */
  error?: string;
  firstRun?: boolean;
  resumed?: boolean;
  /** Push once or Pull once. */
  once?: "upload" | "download";
};

export const LOG_LIMIT = 1000;
const LOG_KEY = "astralsync:sync-log";

function sum(report: SyncReport, side: "server" | "local"): number {
  return (
    report.created[side] + report.updated[side] + report.moved[side] + report.deleted[side] + report.reordered[side]
  );
}

export function entryFromReport(report: SyncReport, at: Date, once?: "upload" | "download"): LogEntry {
  const entry: LogEntry = {
    at: at.toISOString(),
    outcome: report.pending ? "planned" : "synced",
    changes: { vault: sum(report, "server"), browser: sum(report, "local") },
    conflicts: report.conflicts + report.rejected,
    ignored: report.ignored.length,
  };
  if (report.pending) entry.pending = { vault: report.pending.server, browser: report.pending.local };
  if (report.firstRun) entry.firstRun = true;
  if (report.resumed) entry.resumed = true;
  if (once) entry.once = once;
  return entry;
}

/** A label for an error that says what kind of failure it was and nothing else. */
export function errorKind(error: unknown): string {
  if (error && typeof error === "object") {
    const named = error as { name?: string; status?: number };
    if (typeof named.status === "number") return `http-${named.status}`;
    if (named.name === "TypeError") return "network"; // fetch rejects with TypeError when offline
    if (named.name === "FailsafeError") return "failsafe";
    if (named.name === "OutsideRootError") return "outside-root";
    if (typeof named.name === "string" && /^[A-Za-z]{1,40}$/.test(named.name)) return named.name;
  }
  return "unknown";
}

export function append(log: LogEntry[], entry: LogEntry, limit = LOG_LIMIT): LogEntry[] {
  const next = [...log, entry];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

export async function readLog(): Promise<LogEntry[]> {
  const stored = await browser.storage.local.get(LOG_KEY);
  const value = stored[LOG_KEY];
  return Array.isArray(value) ? (value as LogEntry[]) : [];
}

export async function writeLog(entry: LogEntry): Promise<void> {
  await browser.storage.local.set({ [LOG_KEY]: append(await readLog(), entry) });
}

export async function clearLog(): Promise<void> {
  await browser.storage.local.remove(LOG_KEY);
}

const REASON_TEXT: Record<IgnoreReason, string> = {
  separator: "separators",
  "unsupported-url": "addresses that are not http or https",
  "duplicate-url": "bookmarks whose address is already synced elsewhere in the folder",
  "duplicate-folder": "folders with the same name as a sibling",
  "inside-ignored-folder": "items inside a folder that is not synced",
  "no-stash": "bookmarks with no Stash to go to",
};

/** "3 addresses that are not http or https, 1 separator" style lines, most common first. */
export function ignoredSummary(ignored: Array<{ reason: IgnoreReason }>): Array<{ reason: IgnoreReason; count: number; text: string }> {
  const counts = new Map<IgnoreReason, number>();
  for (const item of ignored) counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => ({ reason, count, text: REASON_TEXT[reason] }));
}
