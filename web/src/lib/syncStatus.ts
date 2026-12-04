import { formatRelativeTime } from "./format";
import type { Device } from "./types";

export type SyncSummary = {
  /**
   * `live`: a browser is online. `idle`: paired, none online. `none`: nothing paired.
   * `attention`: a browser's sync is waiting for the owner (review, or changes held back).
   */
  tone: "live" | "idle" | "none" | "attention";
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
  const review = bySeen.find((device) => device.sync?.needsReview);
  if (review) {
    return { tone: "attention", label: "Needs review", detail: `${review.name} · open the extension to apply or cancel` };
  }
  const online = bySeen.find((device) => device.online);
  if (online) {
    return {
      tone: "live",
      label: "Synced",
      detail: `${online.name} · ${formatRelativeTime(lastSyncAt ?? online.lastSeenAt)}`,
    };
  }
  const latest = bySeen[0];
  return { tone: "idle", label: "Last sync", detail: `${latest.name} · ${formatRelativeTime(latest.lastSeenAt)}` };
}

export type FleetStatus = {
  tone: "live" | "idle" | "none" | "attention";
  /** One line for the top bar and sidebar: what the sync is doing, or when it last ran. */
  text: string;
};

/**
 * The line shown on every desktop page. It reads the same devices as the Devices page, so the
 * two cannot disagree: review and waiting changes come first, then online, then the last sync.
 */
export function summarizeFleet(devices: Device[], lastSyncAt: string | null): FleetStatus {
  if (devices.length === 0) return { tone: "none", text: "No browser paired" };
  const review = devices.filter((device) => device.sync?.needsReview).length;
  if (review > 0) return { tone: "attention", text: review === 1 ? "1 browser needs review" : `${review} browsers need review` };
  const waiting = devices.reduce((sum, device) => sum + (device.sync?.pending ?? 0), 0);
  if (waiting > 0) return { tone: "attention", text: `${waiting} ${waiting === 1 ? "change" : "changes"} waiting` };
  const latest = [...devices].sort((a, b) => seen(b) - seen(a))[0];
  const when = formatRelativeTime(lastSyncAt ?? latest.lastSeenAt);
  if (devices.some((device) => device.online)) return { tone: "live", text: `Synced · ${when}` };
  return { tone: "idle", text: `Last sync ${when}` };
}

export type DeviceStatus = {
  /** `attention`: the owner has something to do. `live`: online. `idle`: offline. */
  tone: "live" | "idle" | "attention";
  /** One short phrase, computed from what the browser reported. */
  label: string;
};

/** One browser's line on the web Overview: review first, then waiting changes, then online or offline. */
export function deviceStatus(device: Device): DeviceStatus {
  if (device.sync?.needsReview) return { tone: "attention", label: "Needs review" };
  const waiting = device.sync?.pending ?? 0;
  if (waiting > 0) return { tone: "attention", label: `${waiting} ${waiting === 1 ? "change" : "changes"} waiting` };
  return device.online ? { tone: "live", label: "Online" } : { tone: "idle", label: "Offline" };
}
