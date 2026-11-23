/** merge: both ways. upload: this browser is the source. download: the vault is the source. */
export type SyncStrategy = "merge" | "upload" | "download";

export type ExtensionConfig = {
  serverUrl: string;
  deviceToken: string;
  syncBookmarks: boolean;
  syncHistory: boolean;
  syncTabs: boolean;
  syncStrategy: SyncStrategy;
  /** Automatic runs only count what is waiting; changes apply when the owner presses Sync now. */
  notifyOnly: boolean;
};

/** A bookmark sync that stopped for the owner's review. Counts only, never titles or URLs. */
export type BookmarkReview = {
  deletes: number;
  additions: number;
  limit: number;
  /** The vault's guard stopped it, rather than this browser's failsafe. */
  fromServer: boolean;
};

export type SyncStatus = {
  ok: boolean;
  message: string;
  syncedAt: string | null;
  bookmarkCount?: number;
  historyCount?: number;
  tabCount?: number;
  deviceName?: string;
  /** Bookmark sync is waiting for Apply once or Cancel. */
  review?: BookmarkReview;
  /** The owner cancelled a review; bookmark sync waits for the next Sync now. */
  paused?: boolean;
  /** Notify-only: bookmark changes waiting, per side. */
  pending?: { vault: number; browser: number };
  /** Bookmarks left out of sync (unsupported address, duplicate, ...). */
  ignored?: number;
  /** Why they were left out, counts per reason. */
  ignoredReasons?: Array<{ reason: string; count: number; text: string }>;
  /** After failures, automatic syncs wait until then (ISO time). */
  retryAt?: string;
};

export const DEFAULT_CONFIG: ExtensionConfig = {
  serverUrl: "http://localhost:8080",
  deviceToken: "",
  syncBookmarks: true,
  // History and tab collection are opt-in. The dashboard can show seeded
  // examples before a browser is paired.
  syncHistory: false,
  syncTabs: false,
  syncStrategy: "merge",
  notifyOnly: false,
};

const CONFIG_KEY = "astralsync:config";
const STATUS_KEY = "astralsync:status";

export async function getConfig(): Promise<ExtensionConfig> {
  const stored = await browser.storage.local.get(CONFIG_KEY);
  return { ...DEFAULT_CONFIG, ...(stored[CONFIG_KEY] as Partial<ExtensionConfig> | undefined) };
}

export async function saveConfig(config: ExtensionConfig): Promise<void> {
  await browser.storage.local.set({ [CONFIG_KEY]: config });
}

export async function getStatus(): Promise<SyncStatus | null> {
  const stored = await browser.storage.local.get(STATUS_KEY);
  return (stored[STATUS_KEY] as SyncStatus | undefined) ?? null;
}

export async function saveStatus(status: SyncStatus): Promise<void> {
  await browser.storage.local.set({ [STATUS_KEY]: status });
}

export function normalizeServerUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}
