import { buildTree, capTree, MENU_LIMIT, type FolderNode, type VaultFolder } from "./folderTree";

/** One right-click menu entry, in the order it is created. */
export type MenuSpec = {
  id: string;
  parentId?: string;
  title?: string;
  type?: "separator";
  contexts: Array<"page" | "link">;
};

export const ROOT_ID = "as-root";
const CONTEXTS: MenuSpec["contexts"] = ["page", "link"];
const TITLE_LIMIT = 60;

export type MenuAction =
  | { kind: "save"; folderId: string }
  | { kind: "new-folder" }
  | { kind: "more-folders" }
  | { kind: "save-all-tabs" }
  | { kind: "pair" };

/** What a menu id asks for. Ids that only open a submenu or separate items return null. */
export function parseMenuId(id: string | number): MenuAction | null {
  const text = String(id);
  if (text.startsWith("save:")) return { kind: "save", folderId: text.slice("save:".length) };
  if (text === "new-folder") return { kind: "new-folder" };
  if (text === "more-folders") return { kind: "more-folders" };
  if (text === "save-all-tabs") return { kind: "save-all-tabs" };
  if (text === "pair") return { kind: "pair" };
  return null;
}

/** Folder names are the owner's text. Firefox reads "&" as an access key, so it is doubled there. */
export function menuTitle(name: string, firefox: boolean): string {
  const trimmed = name.trim() || "Untitled";
  const short = trimmed.length > TITLE_LIMIT ? `${trimmed.slice(0, TITLE_LIMIT - 1)}…` : trimmed;
  return firefox ? short.replaceAll("&", "&&") : short;
}

export type MenuState = {
  paired: boolean;
  firefox?: boolean;
  limit?: number;
  /** Offer "Save all tabs in this window". */
  saveAllTabs?: boolean;
};

/**
 * The whole menu as a flat list, parents before children. A folder that has
 * subfolders becomes a submenu whose first entry saves into the folder itself,
 * because a menu item with children cannot be clicked.
 */
export function buildMenu(folders: VaultFolder[], state: MenuState): MenuSpec[] {
  const firefox = state.firefox ?? false;
  const specs: MenuSpec[] = [{ id: ROOT_ID, title: "Save to AstralSync", contexts: CONTEXTS }];
  const add = (spec: Omit<MenuSpec, "contexts">) => specs.push({ ...spec, contexts: CONTEXTS });

  if (!state.paired) {
    add({ id: "pair", parentId: ROOT_ID, title: "Pair this browser first…" });
    return specs;
  }

  const { nodes, hidden } = capTree(buildTree(folders), state.limit ?? MENU_LIMIT);
  if (nodes.length === 0) {
    // The folder list has not arrived yet: Inbox always exists.
    add({ id: "save:", parentId: ROOT_ID, title: "Inbox" });
  } else {
    const place = (node: FolderNode, parent: string) => {
      if (node.children.length === 0) {
        add({ id: `save:${node.id}`, parentId: parent, title: menuTitle(node.name, firefox) });
        return;
      }
      add({ id: `dir:${node.id}`, parentId: parent, title: menuTitle(node.name, firefox) });
      add({ id: `save:${node.id}`, parentId: `dir:${node.id}`, title: "Save here" });
      add({ id: `sep:${node.id}`, parentId: `dir:${node.id}`, type: "separator" });
      for (const child of node.children) place(child, `dir:${node.id}`);
    };
    for (const node of nodes) place(node, ROOT_ID);
  }

  add({ id: "sep:tail", parentId: ROOT_ID, type: "separator" });
  if (hidden > 0) add({ id: "more-folders", parentId: ROOT_ID, title: `More folders… (${hidden})` });
  add({ id: "new-folder", parentId: ROOT_ID, title: "New folder…" });
  if (state.saveAllTabs) {
    add({ id: "sep:all", parentId: ROOT_ID, type: "separator" });
    add({ id: "save-all-tabs", parentId: ROOT_ID, title: "Save all tabs in this window…" });
  }
  return specs;
}

/** The part of the menus API the extension uses, so a test can stand in for it. */
export type MenusApi = {
  removeAll: () => Promise<void>;
  create: (spec: Record<string, unknown>) => unknown;
};

let queue: Promise<void> = Promise.resolve();

/**
 * Replaces the menu with `specs`. removeAll then create keeps it correct when the
 * service worker restarts, and calls are queued so two rebuilds never interleave.
 */
export function applyMenu(api: MenusApi, specs: MenuSpec[]): Promise<void> {
  const run = async () => {
    await api.removeAll();
    for (const spec of specs) {
      const { type, ...rest } = spec;
      api.create(type ? { ...rest, type } : rest);
    }
  };
  queue = queue.then(run, run);
  return queue;
}
