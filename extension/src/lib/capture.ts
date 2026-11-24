import { saveLink, type SaveResult } from "./save";
import { showResult } from "./toast/show";

export type CaptureTab = { id?: number; url?: string; title?: string };

/**
 * Saves a link and tells the owner in words. `tab` is where the toast appears;
 * it is the page the action happened on. Never throws.
 */
export async function capture(
  link: { url: string; title?: string; folderId?: string },
  tab: CaptureTab | undefined,
  afterSave?: (result: SaveResult) => void,
): Promise<SaveResult> {
  const result = await saveLink(link);
  await showResult(result, tab).catch(() => undefined);
  if (result.status !== "failed") afterSave?.(result);
  return result;
}

export async function activeTab(): Promise<CaptureTab | undefined> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}
