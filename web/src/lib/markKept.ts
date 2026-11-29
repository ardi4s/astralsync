import type { QueryClient } from "@tanstack/react-query";
import type { ActiveTab, HistoryEvent, OverviewResponse } from "./types";

type Kept = { url: string; bookmarked?: boolean };

function mark<T extends Kept>(rows: T[], url: string): T[] {
  return rows.map((row) => (row.url === url ? { ...row, bookmarked: true } : row));
}

/**
 * After a Keep, show the rows with the same address as kept right away. The refetch that
 * follows replaces this with the server's answer (it also catches other spellings of the address).
 */
export function markKept(queryClient: QueryClient, url: string): void {
  queryClient.setQueryData<{ events: HistoryEvent[]; total: number }>(["history"], (data) =>
    data ? { ...data, events: mark(data.events, url) } : data,
  );
  queryClient.setQueryData<{ tabs: ActiveTab[] }>(["tabs"], (data) => (data ? { ...data, tabs: mark(data.tabs, url) } : data));
  queryClient.setQueryData<OverviewResponse>(["overview"], (data) =>
    data ? { ...data, recentHistory: mark(data.recentHistory, url) } : data,
  );
}

/** The toast after a Keep: the server says whether a bookmark was made. */
export function keptMessage(created: boolean): string {
  return created ? "Kept in Stash." : "Already in Stash.";
}
