export type DayGroup<T> = { key: string; label: string; items: T[] };

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const older = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric" });

/**
 * Splits a list into local calendar days, keeping the input order: "Today",
 * "Yesterday", then "Mon, Nov 17". Rows with an unreadable date go to "Earlier".
 * A day that comes back later in the list starts a new group, so order never changes.
 */
export function groupByDay<T>(items: T[], dateOf: (item: T) => string, now: Date = new Date()): DayGroup<T>[] {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const date = new Date(dateOf(item));
    const valid = !Number.isNaN(date.getTime());
    const key = valid ? dayKey(date) : "unknown";
    const label = !valid ? "Earlier" : key === today ? "Today" : key === yesterday ? "Yesterday" : older.format(date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label, items: [item] });
  }
  return groups;
}
