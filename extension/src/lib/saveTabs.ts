import { getConfig, type ExtensionConfig } from "./config";
import { createFolder } from "./folders";
import { failed, saveLink } from "./save";
import { isSyncableUrl, normalizeUrl } from "./sync/url";
import type { FailCode } from "./vault";

export type TabLike = { url?: string; title?: string; incognito?: boolean };
export type TabLink = { url: string; title?: string };

export type TabPlan = {
  /** Web pages to save, each address once. */
  links: TabLink[];
  /** Not a web page, or in a private window. */
  skipped: number;
  /** The same address as an earlier tab in this window. */
  repeated: number;
};

/** Which tabs of a window can be saved. Private windows and non-web pages are left out. */
export function planTabs(tabs: TabLike[]): TabPlan {
  const seen = new Set<string>();
  const links: TabLink[] = [];
  let skipped = 0;
  let repeated = 0;
  for (const tab of tabs) {
    if (tab.incognito || !isSyncableUrl(tab.url)) {
      skipped += 1;
      continue;
    }
    const key = normalizeUrl(tab.url);
    if (seen.has(key)) {
      repeated += 1;
      continue;
    }
    seen.add(key);
    links.push({ url: tab.url, title: tab.title || undefined });
  }
  return { links, skipped, repeated };
}

/** "Tabs 2026-11-24 10:32", from local time. */
export function defaultFolderName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Tabs ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export type TabsOutcome =
  | {
      ok: true;
      folderId: string;
      folderName: string;
      saved: number;
      /** Already in the vault elsewhere; left where they are. */
      existing: number;
      failed: number;
      skipped: number;
      repeated: number;
    }
  | { ok: false; message: string };

const PARALLEL = 4;

/**
 * Creates one folder and puts every web tab of the window in it. The vault
 * dedupes by address, so a tab that is already saved stays where it is and is
 * counted as existing. Never throws.
 */
export async function saveTabs(
  name: string,
  tabs: TabLike[],
  deps: { config?: ExtensionConfig; fetchImpl?: typeof fetch } = {},
  /** Put on every saved tab. */
  tags: string[] = [],
): Promise<TabsOutcome> {
  const plan = planTabs(tabs);
  if (plan.links.length === 0) return { ok: false, message: "There are no web pages in this window to save." };
  const config = deps.config ?? (await getConfig());
  const created = await createFolder(name, null, deps.fetchImpl, config);
  if (!created.ok) return { ok: false, message: created.message };

  let saved = 0;
  let existing = 0;
  let failedCount = 0;
  let stop: FailCode | null = null;
  let next = 0;
  const worker = async () => {
    while (next < plan.links.length && !stop) {
      const link = plan.links[next++]!;
      const result = await saveLink({ ...link, folderId: created.folder.id, tags }, { config, fetchImpl: deps.fetchImpl });
      if (result.status === "failed") {
        failedCount += 1;
        // The key or the connection is the problem, so the rest would fail the same way.
        if (result.code === "rejected_key" || result.code === "unreachable") stop = result.code;
      } else if (result.status === "saved") saved += 1;
      else existing += 1;
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, plan.links.length) }, worker));

  if (stop) {
    return { ok: false, message: `${failed(stop).message} The new folder was created and holds ${saved} tabs.` };
  }
  return {
    ok: true,
    folderId: created.folder.id,
    folderName: created.folder.name,
    saved,
    existing,
    failed: failedCount,
    skipped: plan.skipped,
    repeated: plan.repeated,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The words for a finished batch: a title and one line. No address or page title. */
export function describeTabs(outcome: TabsOutcome): { kind: "saved" | "failed"; title: string; detail: string } {
  if (!outcome.ok) return { kind: "failed", title: "Failed", detail: outcome.message };
  const extras = [
    outcome.existing > 0 ? `${outcome.existing} already saved elsewhere` : "",
    outcome.repeated > 0 ? `${plural(outcome.repeated, "repeat", "repeats")} left out` : "",
    outcome.skipped > 0 ? `${outcome.skipped} not web pages` : "",
    outcome.failed > 0 ? `${outcome.failed} failed` : "",
  ].filter(Boolean);
  const head = `Added ${plural(outcome.saved, "tab", "tabs")} to ${outcome.folderName}.`;
  return {
    kind: outcome.failed > 0 && outcome.saved === 0 ? "failed" : "saved",
    title: outcome.failed > 0 && outcome.saved === 0 ? "Failed" : "Saved",
    detail: extras.length > 0 ? `${head} ${extras.join(", ")}.` : head,
  };
}
