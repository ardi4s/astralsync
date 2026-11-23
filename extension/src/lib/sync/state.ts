import type { Item, SerializedForest } from "./forest";

/** What the engine remembers between runs. */
export type SyncState = {
  version: 1;
  /** The browser folder this state belongs to; a different root starts over. */
  rootId: string;
  /** Position in the vault's change feed that `mirror` reflects. */
  cursor: number;
  /** The vault's items at `cursor`. */
  mirror: Item[];
  /** The tree both sides agreed on at the end of the last run, in server IDs. */
  cache: SerializedForest;
  /** Browser ID -> server ID. */
  mapping: Record<string, string>;
};

/**
 * Marks a run that started writing. It is cleared when the run finishes. It
 * records how much the run deletes and adds, so a resumed run may finish that
 * work without asking again, but nothing beyond it.
 */
export type RunMarker = { runId: string; startedAt: number; deletes?: number; additions?: number };

export interface StateStore {
  load(): Promise<SyncState | null>;
  save(state: SyncState): Promise<void>;
  clear(): Promise<void>;
  loadRun(): Promise<RunMarker | null>;
  saveRun(run: RunMarker | null): Promise<void>;
}

export class MemoryStateStore implements StateStore {
  private value: string | null = null;
  private run: RunMarker | null = null;

  async loadRun(): Promise<RunMarker | null> {
    return this.run;
  }

  async saveRun(run: RunMarker | null): Promise<void> {
    this.run = run;
  }

  async load(): Promise<SyncState | null> {
    return this.value === null ? null : (JSON.parse(this.value) as SyncState);
  }

  async save(state: SyncState): Promise<void> {
    this.value = JSON.stringify(state);
  }

  async clear(): Promise<void> {
    this.value = null;
  }
}

const STATE_KEY = "astralsync:sync-state";
const RUN_KEY = "astralsync:sync-run";

/** Keeps the state in `storage.local`, which is never synced between devices. */
export class BrowserStateStore implements StateStore {
  async load(): Promise<SyncState | null> {
    const stored = await browser.storage.local.get(STATE_KEY);
    const value = stored[STATE_KEY] as SyncState | undefined;
    return value && value.version === 1 ? value : null;
  }

  async save(state: SyncState): Promise<void> {
    await browser.storage.local.set({ [STATE_KEY]: state });
  }

  async clear(): Promise<void> {
    await browser.storage.local.remove([STATE_KEY, RUN_KEY]);
  }

  async loadRun(): Promise<RunMarker | null> {
    const stored = await browser.storage.local.get(RUN_KEY);
    return (stored[RUN_KEY] as RunMarker | undefined) ?? null;
  }

  async saveRun(run: RunMarker | null): Promise<void> {
    if (run) await browser.storage.local.set({ [RUN_KEY]: run });
    else await browser.storage.local.remove(RUN_KEY);
  }
}
