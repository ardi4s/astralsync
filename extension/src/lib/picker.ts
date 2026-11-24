/** What the picker window needs to know: the link to save, and where the toast belongs. */
export type LinkPickerArgs = {
  mode: "choose" | "new";
  url: string;
  title?: string;
  /** The tab the owner was on, so the result toast appears there. */
  tabId?: number;
};

/** Save every tab of a window: the window picker asks for a name first. */
export type TabsPickerArgs = { mode: "tabs"; windowId?: number };

export type PickerArgs = LinkPickerArgs | TabsPickerArgs;

const WIDTH = 420;
const HEIGHT = 600;

export function pickerQuery(args: PickerArgs): string {
  if (args.mode === "tabs") {
    const tabs = new URLSearchParams({ mode: "tabs" });
    if (args.windowId !== undefined) tabs.set("window", String(args.windowId));
    return tabs.toString();
  }
  const query = new URLSearchParams({ mode: args.mode, url: args.url });
  if (args.title) query.set("title", args.title);
  if (args.tabId !== undefined) query.set("tab", String(args.tabId));
  return query.toString();
}

export function parsePickerQuery(search: string): PickerArgs | null {
  const query = new URLSearchParams(search);
  const url = query.get("url");
  const mode = query.get("mode");
  if (mode === "tabs") {
    const win = query.get("window");
    return { mode, windowId: win && /^\d+$/.test(win) ? Number(win) : undefined };
  }
  if (!url || (mode !== "choose" && mode !== "new")) return null;
  const tab = query.get("tab");
  return {
    mode,
    url,
    title: query.get("title") ?? undefined,
    tabId: tab && /^\d+$/.test(tab) ? Number(tab) : undefined,
  };
}

/** Opens the picker in a small window of its own, because a menu cannot take typed input. */
export async function openPicker(args: PickerArgs): Promise<void> {
  const path = `/picker.html?${pickerQuery(args)}`;
  const url = (browser.runtime.getURL as (path: string) => string)(path);
  await browser.windows.create({ url, type: "popup", width: WIDTH, height: HEIGHT });
}
