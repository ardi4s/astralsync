import { holdResult } from "./lastSave";
import type { SaveResult } from "../save";
import { injectable, payloadFor, scopeToHost, type ShowPath } from "./payload";
import toastCss from "./toast.css?inline";
import { renderToast, type ToastPayload } from "./view";

type ActionApi = {
  openPopup?: () => Promise<void>;
  setTitle: (details: { title: string }) => Promise<void>;
};

function actionApi(): ActionApi | undefined {
  return (browser.action ?? (browser as unknown as { browserAction?: ActionApi }).browserAction) as ActionApi | undefined;
}

/**
 * Shows the result of a save. First choice is a toast in the page. When the page
 * cannot be scripted, the result is held for the popup and the popup is opened;
 * when even that is refused, the toolbar tooltip carries the words.
 */
export async function showResult(result: SaveResult, tab?: { id?: number; url?: string }): Promise<ShowPath> {
  return showPayload(payloadFor(result), tab);
}

/**
 * Only the toast in the page, with no popup or tooltip fallback. Returns whether it showed.
 * The popup uses it before closing itself: when the page refuses, the popup stays open instead.
 */
export async function injectResult(result: SaveResult, tab?: { id?: number; url?: string }): Promise<boolean> {
  return injectPayload(payloadFor(result), tab);
}

async function injectPayload(payload: ToastPayload, tab?: { id?: number; url?: string }): Promise<boolean> {
  if (tab?.id === undefined || !injectable(tab.url) || !browser.scripting?.executeScript) return false;
  try {
    await browser.scripting.executeScript({
      target: { tabId: tab.id },
      func: renderToast,
      args: [payload, scopeToHost(toastCss)],
    });
    return true;
  } catch {
    // The page refused (a browser page, a store, a PDF viewer).
    return false;
  }
}

/** Same as `showResult` for words that are not a single save, such as a batch of tabs. */
export async function showPayload(payload: ToastPayload, tab?: { id?: number; url?: string }): Promise<ShowPath> {
  if (await injectPayload(payload, tab)) return "inject";
  await holdResult(payload);
  const action = actionApi();
  try {
    if (action?.openPopup) {
      await action.openPopup();
      return "popup";
    }
  } catch {
    // openPopup needs a focused window; some browsers refuse it.
  }
  await action?.setTitle({ title: `AstralSync: ${payload.title}. ${payload.detail}` }).catch(() => undefined);
  return "tooltip";
}
