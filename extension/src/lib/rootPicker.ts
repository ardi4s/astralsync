/**
 * Choosing the browser folder that bookmark sync works in. Pure functions over a
 * bookmark tree, so the rules can be tested without a browser.
 *
 * Rules:
 *   - the browser's own top-level node can never be chosen;
 *   - a folder the browser manages itself (Bookmarks bar, Other bookmarks, ...)
 *     may be chosen, with a warning, because everything in it becomes synced;
 *   - choosing a folder that contains the current sync folder gets a warning,
 *     because the old folder is then synced as an ordinary subfolder.
 */

export type TreeNode = {
  id: string;
  parentId?: string;
  title: string;
  url?: string;
  type?: "bookmark" | "folder" | "separator";
  children?: TreeNode[];
};

export type RootWarning = "browser-folder" | "contains-current" | "inside-current";

export type RootChoice = {
  id: string;
  /** "Bookmarks bar / Reading" */
  path: string;
  depth: number;
  /** Bookmarks inside, at any depth. */
  bookmarks: number;
  /** Folders inside, at any depth. */
  folders: number;
  warnings: RootWarning[];
  current: boolean;
};

function isFolder(node: TreeNode): boolean {
  if (node.type) return node.type === "folder";
  return node.url === undefined;
}

function count(node: TreeNode): { bookmarks: number; folders: number } {
  let bookmarks = 0;
  let folders = 0;
  for (const child of node.children ?? []) {
    if (child.type === "separator") continue;
    if (isFolder(child)) {
      folders += 1;
      const inner = count(child);
      bookmarks += inner.bookmarks;
      folders += inner.folders;
    } else {
      bookmarks += 1;
    }
  }
  return { bookmarks, folders };
}

/** Every folder that can hold the sync, depth-first, with what choosing it would mean. */
export function rootChoices(tree: TreeNode[], currentId: string | null): RootChoice[] {
  const out: RootChoice[] = [];
  // Ancestors of the current sync folder, to spot a choice that contains it.
  const ancestorsOfCurrent = new Set<string>();
  const walkPath = (nodes: TreeNode[], trail: string[]): boolean => {
    for (const node of nodes) {
      if (node.id === currentId) {
        for (const id of trail) ancestorsOfCurrent.add(id);
        return true;
      }
      if (node.children && walkPath(node.children, [...trail, node.id])) return true;
    }
    return false;
  };
  if (currentId) walkPath(tree, []);

  const visit = (node: TreeNode, depth: number, prefix: string, insideCurrent: boolean) => {
    if (!isFolder(node)) return;
    const title = node.title.trim() || "(untitled)";
    const path = prefix ? `${prefix} / ${title}` : title;
    const warnings: RootWarning[] = [];
    if (depth === 0) warnings.push("browser-folder");
    if (ancestorsOfCurrent.has(node.id)) warnings.push("contains-current");
    if (insideCurrent) warnings.push("inside-current");
    out.push({ id: node.id, path, depth, ...count(node), warnings, current: node.id === currentId });
    for (const child of node.children ?? []) visit(child, depth + 1, path, insideCurrent || node.id === currentId);
  };

  // The browser's top-level node (no parent) is skipped; its children start at depth 0.
  for (const top of tree) {
    if (top.parentId === undefined) {
      for (const child of top.children ?? []) visit(child, 0, "", false);
    } else {
      visit(top, 0, "", false);
    }
  }
  return out;
}

/** Why a folder cannot be the sync root, or null when it can. */
export function rootProblem(node: TreeNode | undefined): string | null {
  if (!node) return "That folder no longer exists.";
  if (!isFolder(node)) return "Only a folder can be the sync folder.";
  if (node.parentId === undefined) return "The browser's top-level bookmark node cannot be the sync folder.";
  return null;
}

export function warningText(warning: RootWarning): string {
  switch (warning) {
    case "browser-folder":
      return "This is one of the browser's own folders. Everything in it will be synced.";
    case "contains-current":
      return "This folder contains your current sync folder. That folder and its contents will sync as an ordinary subfolder.";
    case "inside-current":
      return "This folder is inside your current sync folder.";
  }
}
