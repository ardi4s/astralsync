import { parseMenuId } from "./menu";
import type { PickerArgs } from "./picker";

export type MenuClick = { menuItemId: string | number; linkUrl?: string; pageUrl?: string };
export type MenuTab = { id?: number; windowId?: number; url?: string; title?: string };

/** Everything a menu click can cause, passed in so the rules can be tested alone. */
export type MenuHooks = {
  save: (link: { url: string; title?: string; folderId?: string }, tab: MenuTab | undefined) => Promise<unknown>;
  openPicker: (args: PickerArgs) => Promise<void>;
  openOptions: () => void;
};

/**
 * What a click means. On a link the link is saved; elsewhere the page. A link has
 * no known title, so the vault picks one; the page's own title is used for a page.
 */
export function targetOf(click: MenuClick, tab: MenuTab | undefined): { url: string; title?: string } {
  if (click.linkUrl) return { url: click.linkUrl };
  return { url: tab?.url ?? click.pageUrl ?? "", title: tab?.title };
}

export async function runMenuAction(click: MenuClick, tab: MenuTab | undefined, hooks: MenuHooks): Promise<void> {
  const action = parseMenuId(click.menuItemId);
  if (!action) return;
  const target = targetOf(click, tab);
  switch (action.kind) {
    case "save":
      await hooks.save({ ...target, folderId: action.folderId || undefined }, tab);
      return;
    case "new-folder":
      await hooks.openPicker({ mode: "new", ...target, tabId: tab?.id });
      return;
    case "more-folders":
      await hooks.openPicker({ mode: "choose", ...target, tabId: tab?.id });
      return;
    case "save-all-tabs":
      await hooks.openPicker({ mode: "tabs", windowId: tab?.windowId });
      return;
    case "pair":
      hooks.openOptions();
      return;
  }
}
