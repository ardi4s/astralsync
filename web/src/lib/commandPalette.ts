/** Ranking and keyboard rules for the command palette, kept pure for tests. */
export type Command = {
  id: string;
  group: "Go to" | "Actions" | "Bookmarks";
  label: string;
  hint?: string;
  keywords?: string[];
};

/** 0 = no match; higher is better: prefix of the label, word start, then substring. */
export function scoreCommand(command: Command, query: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return 1;
  const label = command.label.toLowerCase();
  if (label.startsWith(needle)) return 4;
  if (label.split(/[\s:/.-]+/).some((word) => word.startsWith(needle))) return 3;
  if (label.includes(needle)) return 2;
  const extra = [command.hint ?? "", ...(command.keywords ?? [])].join(" ").toLowerCase();
  return extra.includes(needle) ? 1 : 0;
}

const GROUP_ORDER: Command["group"][] = ["Go to", "Actions", "Bookmarks"];

/** Matching commands, grouped in a fixed order, best first inside each group. */
export function rankCommands(commands: Command[], query: string, limitPerGroup = 8): Command[] {
  const scored = commands
    .map((command, index) => ({ command, index, score: scoreCommand(command, query) }))
    .filter((entry) => entry.score > 0);
  return GROUP_ORDER.flatMap((group) =>
    scored
      .filter((entry) => entry.command.group === group)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .slice(0, limitPerGroup)
      .map((entry) => entry.command),
  );
}

/** Next active index for arrow keys, wrapping; null for other keys. */
export function nextActive(key: string, current: number, total: number): number | null {
  if (total === 0) return null;
  if (key === "ArrowDown") return (current + 1) % total;
  if (key === "ArrowUp") return (current - 1 + total) % total;
  if (key === "Home") return 0;
  if (key === "End") return total - 1;
  return null;
}

type KeyLike = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/** Cmd+K on macOS, Ctrl+K elsewhere. Works inside inputs too, like most apps. */
export function isPaletteShortcut(event: KeyLike): boolean {
  return event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
}
