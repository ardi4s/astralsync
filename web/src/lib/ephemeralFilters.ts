/**
 * Filters for the read-only planes (history, open tabs): text, device, time
 * window and the active flag. Pure functions so the pages stay thin.
 */
type DeviceRow = { title: string; url: string; deviceId: string; deviceName: string };

export type DeviceChip = { id: string; name: string; count: number };

/** One chip per device, most rows first, then by name. */
export function deviceChips<T extends DeviceRow>(rows: T[]): DeviceChip[] {
  const byId = new Map<string, DeviceChip>();
  for (const row of rows) {
    const chip = byId.get(row.deviceId) ?? { id: row.deviceId, name: row.deviceName || "Unknown device", count: 0 };
    chip.count += 1;
    byId.set(row.deviceId, chip);
  }
  return [...byId.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function matchesText(row: DeviceRow, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    row.title.toLowerCase().includes(needle) ||
    row.url.toLowerCase().includes(needle) ||
    row.deviceName.toLowerCase().includes(needle)
  );
}

export type TimeRange = "all" | "today" | "7d" | "30d";

export const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  all: "All time",
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
};

export function parseTimeRange(value: string | null): TimeRange {
  return value === "today" || value === "7d" || value === "30d" ? value : "all";
}

/** Earliest timestamp (ms) inside the range, or null for all time. Today starts at local midnight. */
export function rangeStart(range: TimeRange, now: Date = new Date()): number | null {
  if (range === "all") return null;
  if (range === "today") {
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    return midnight.getTime();
  }
  const days = range === "7d" ? 7 : 30;
  return now.getTime() - days * 24 * 60 * 60 * 1000;
}

export function filterHistory<T extends DeviceRow & { visitedAt: string }>(
  rows: T[],
  { query = "", device = "", range = "all" as TimeRange, now = new Date() } = {},
): T[] {
  const start = rangeStart(range, now);
  return rows.filter((row) => {
    if (device && row.deviceId !== device) return false;
    if (start !== null) {
      const at = Date.parse(row.visitedAt);
      if (!Number.isFinite(at) || at < start) return false;
    }
    return matchesText(row, query);
  });
}

export function filterTabs<T extends DeviceRow & { active: boolean }>(
  rows: T[],
  { query = "", device = "", activeOnly = false } = {},
): T[] {
  return rows.filter(
    (row) => (!device || row.deviceId === device) && (!activeOnly || row.active) && matchesText(row, query),
  );
}
