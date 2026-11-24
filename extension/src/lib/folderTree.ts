/** A folder as the vault reports it. */
export type VaultFolder = {
  id: string;
  name: string;
  parentId: string | null;
  systemKind: string;
  position: number;
  count: number;
};

export type FolderNode = VaultFolder & {
  depth: number;
  children: FolderNode[];
};

/** The vault allows nesting up to this depth. */
export const MAX_DEPTH = 8;
/** Most folders a menu shows before the rest moves to "More folders…". */
export const MENU_LIMIT = 150;

function byOrder(a: VaultFolder, b: VaultFolder): number {
  return a.position - b.position || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1);
}

/**
 * Nests a flat folder list. Siblings follow the vault's order. A folder whose
 * parent is missing becomes a top-level folder, and a cycle cannot loop: each
 * folder is placed once.
 */
export function buildTree(folders: VaultFolder[]): FolderNode[] {
  const known = new Set(folders.map((folder) => folder.id));
  const children = new Map<string | null, VaultFolder[]>();
  for (const folder of folders) {
    const parent = folder.parentId && known.has(folder.parentId) && folder.parentId !== folder.id ? folder.parentId : null;
    const list = children.get(parent) ?? [];
    list.push(folder);
    children.set(parent, list);
  }
  const placed = new Set<string>();
  const grow = (parent: string | null, depth: number): FolderNode[] => {
    const nodes: FolderNode[] = [];
    for (const folder of (children.get(parent) ?? []).slice().sort(byOrder)) {
      if (placed.has(folder.id)) continue;
      placed.add(folder.id);
      nodes.push({ ...folder, depth, children: grow(folder.id, depth + 1) });
    }
    return nodes;
  };
  return grow(null, 0);
}

/** Folders in reading order, each with the whole path above it. */
export function flatten(nodes: FolderNode[]): FolderNode[] {
  const out: FolderNode[] = [];
  const visit = (list: FolderNode[]) => {
    for (const node of list) {
      out.push(node);
      visit(node.children);
    }
  };
  visit(nodes);
  return out;
}

export function countFolders(nodes: FolderNode[]): number {
  return flatten(nodes).length;
}

/**
 * Keeps at most `limit` folders, shallow ones first, so a deep folder never
 * hides a top-level one. Every kept folder keeps its parent. `hidden` is what
 * did not fit.
 */
export function capTree(nodes: FolderNode[], limit = MENU_LIMIT): { nodes: FolderNode[]; hidden: number } {
  const total = countFolders(nodes);
  if (total <= limit) return { nodes, hidden: 0 };
  const keep = new Set<string>();
  let level = nodes;
  while (level.length > 0 && keep.size < limit) {
    for (const node of level) {
      if (keep.size >= limit) break;
      keep.add(node.id);
    }
    level = level.flatMap((node) => node.children);
  }
  const prune = (list: FolderNode[]): FolderNode[] =>
    list.filter((node) => keep.has(node.id)).map((node) => ({ ...node, children: prune(node.children) }));
  return { nodes: prune(nodes), hidden: total - keep.size };
}

/** "Reading / Go / Tour" for a folder; used where a path is clearer than a name. */
export function pathOf(folders: VaultFolder[], id: string): string {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const names: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return names.join(" / ");
}

/** A folder name as the vault will accept it, or the reason it will not. */
export function folderNameProblem(
  name: string,
  parent: FolderNode | null,
  siblings: VaultFolder[],
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Give the folder a name.";
  if (trimmed.length > 200) return "Use a shorter name.";
  if (parent && parent.depth + 1 >= MAX_DEPTH) return "Folders can nest up to 8 levels. Pick a higher parent.";
  const lower = trimmed.toLowerCase();
  if (siblings.some((sibling) => sibling.name.trim().toLowerCase() === lower)) {
    return "A folder with this name already exists there.";
  }
  return null;
}
