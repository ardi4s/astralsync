import { formatRelativeTime } from "./format";
import type { Device } from "./types";

export type SyncSummary = {
  /** `live`: a browser is online. `idle`: paired, none online. `none`: nothing paired. */
  tone: "live" | "idle" | "none";
  /** The pill text; empty when there is no pill. */
  label: string;
  /** "Chrome on macOS · 2 min ago". */
  detail: string;
};

function seen(device: Device): number {
  const time = device.lastSeenAt ? Date.parse(device.lastSeenAt) : Number.NaN;
  return Number.isNaN(time) ? 0 : time;
}

/** One line for the Home header: which browser synced last, and whether any is online. */
export function summarizeSync(devices: Device[], lastSyncAt: string | null): SyncSummary {
  if (devices.length === 0) return { tone: "none", label: "", detail: "No browser paired yet" };
  const bySeen = [...devices].sort((a, b) => seen(b) - seen(a));
  const online = bySeen.find((device) => device.online);
  if (online) {
    return {
      tone: "live",
      label: "Synced",
      detail: `${online.name} · ${formatRelativeTime(lastSyncAt ?? online.lastSeenAt)}`,
    };
  }
  const latest = bySeen[0];
  return { tone: "idle", label: "Offline", detail: `${latest.name} · ${formatRelativeTime(latest.lastSeenAt)}` };
}
