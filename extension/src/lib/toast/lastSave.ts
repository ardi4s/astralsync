import type { ToastPayload } from "./view";

const KEY = "astralsync:last-save";

/** A result nobody could be shown in the page. The popup reads it once and clears it. */
export type PendingResult = { at: string; payload: ToastPayload };

export async function holdResult(payload: ToastPayload): Promise<void> {
  await browser.storage.local.set({ [KEY]: { at: new Date().toISOString(), payload } satisfies PendingResult });
}

/** Returns the held result if it is under a minute old, and forgets it either way. */
export async function takeHeldResult(now = Date.now()): Promise<PendingResult | null> {
  const stored = await browser.storage.local.get(KEY);
  const held = stored[KEY] as PendingResult | undefined;
  if (!held) return null;
  await browser.storage.local.remove(KEY);
  return now - Date.parse(held.at) <= 60_000 ? held : null;
}
