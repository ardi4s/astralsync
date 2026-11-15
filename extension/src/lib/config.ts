export type ExtensionConfig = {
  serverUrl: string;
  deviceToken: string;
  syncBookmarks: boolean;
  syncHistory: boolean;
  syncTabs: boolean;
};

export type SyncStatus = {
  ok: boolean;
  message: string;
  syncedAt: string | null;
  bookmarkCount?: number;
  historyCount?: number;
  tabCount?: number;
  deviceName?: string;
};

export const DEFAULT_CONFIG: ExtensionConfig = {
  serverUrl: "http://localhost:8080",
  deviceToken: "",
  syncBookmarks: true,
  // History and tab collection are opt-in. The dashboard can show seeded
  // examples before a browser is paired.
  syncHistory: false,
  syncTabs: false,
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
