import { formatRelativeTime } from "./format";
import { deviceStatus } from "./syncStatus";
import type { ActiveTab, Device } from "./types";

/** The line under a count on the web Overview. Always computed from what the vault holds, never fixed text. */
export type StatNote = { text: string; tone?: "live" | "attention" };

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** How much of the library is still waiting in the Stash. */
export function bookmarksNote(stashCount: number | undefined): StatNote | undefined {
  if (stashCount === undefined) return undefined;
  return { text: stashCount > 0 ? `${stashCount} in Stash` : "Stash is empty" };
}

/** When the newest visit arrived. */
export function historyNote(latestVisitAt: string | undefined, total: number | undefined): StatNote | undefined {
  if (total === undefined) return undefined;
  return { text: latestVisitAt ? `Latest ${formatRelativeTime(latestVisitAt)}` : "No visits yet" };
}

/** How many browsers the open tabs come from. */
export function tabsNote(tabs: ActiveTab[] | undefined): StatNote | undefined {
  if (!tabs) return undefined;
  if (tabs.length === 0) return { text: "None open" };
  return { text: `From ${plural(new Set(tabs.map((tab) => tab.deviceId)).size, "browser", "browsers")}` };
}

/** Online browsers, or how many need the owner first. */
export function browsersNote(devices: Device[] | undefined): StatNote | undefined {
  if (!devices) return undefined;
  if (devices.length === 0) return { text: "None paired" };
  const attention = devices.filter((device) => deviceStatus(device).tone === "attention").length;
  if (attention > 0) return { text: `${attention} need${attention === 1 ? "s" : ""} attention`, tone: "attention" };
  const online = devices.filter((device) => device.online).length;
  return online > 0 ? { text: `${online} online`, tone: "live" } : { text: "None online" };
}
