/**
 * A forest is a bookmark tree flattened into items with explicit child order.
 * The sync engine keeps four of them, all in the server's ID space:
 *
 *   local  what the browser has now (unmapped items get a provisional ID)
 *   server what the vault has now
 *   cache  what both agreed on at the end of the last successful run
 *   merged what both should become
 *
 * The top level is the vault's virtual root: its children are the vault's
 * top-level folders. They sit under the chosen browser folder.
 */

export type Kind = "folder" | "bookmark";

export type Item = {
  id: string;
  kind: Kind;
  /** Parent folder ID, or null for a top-level folder. */
  parent: string | null;
  title: string;
  /** Empty for folders. */
  url: string;
  /** Server version when known; 0 for items that exist only locally. */
  version: number;
  /** "" for a custom folder, otherwise the server's system kind (inbox, bar, ...). */
  system: string;
  /** Server position, used only to derive the order of a server forest. */
  position?: number;
};

export type SerializedForest = {
  items: Item[];
  /** Child order per parent; the empty string is the top level. */
  order: Array<[string, string[]]>;
};

export class Forest {
  readonly items = new Map<string, Item>();
  readonly order = new Map<string | null, string[]>();

  get(id: string): Item | undefined {
    return this.items.get(id);
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  children(parent: string | null): string[] {
    return this.order.get(parent) ?? [];
  }

  /** Adds an item at `index` among its siblings (the end by default). */
  add(item: Item, index?: number): void {
    this.items.set(item.id, item);
    const siblings = this.order.get(item.parent) ?? [];
    this.order.set(item.parent, siblings);
    if (index === undefined || index >= siblings.length) siblings.push(item.id);
    else siblings.splice(Math.max(0, index), 0, item.id);
  }

  setOrder(parent: string | null, ids: string[]): void {
    this.order.set(parent, ids);
  }

  clone(): Forest {
    const copy = new Forest();
    for (const [id, item] of this.items) copy.items.set(id, { ...item });
    for (const [parent, ids] of this.order) copy.order.set(parent, [...ids]);
    return copy;
  }

  /** Items in depth-first order from the top level, parents before children. */
  walk(): Item[] {
    const out: Item[] = [];
    const seen = new Set<string>();
    const visit = (parent: string | null) => {
      for (const id of this.children(parent)) {
        const item = this.items.get(id);
        if (!item || seen.has(id)) continue;
        seen.add(id);
        out.push(item);
        if (item.kind === "folder") visit(id);
      }
    };
    visit(null);
    // Anything unreachable from the top level still counts as an item.
    for (const item of this.items.values()) if (!seen.has(item.id)) out.push(item);
    return out;
  }

  /** Depth of a folder: 1 for a top-level folder. Items count their parent's depth + 1. */
  depth(id: string): number {
    let depth = 0;
    let cur = this.items.get(id);
    const guard = new Set<string>();
    while (cur && !guard.has(cur.id)) {
      guard.add(cur.id);
      depth += 1;
      cur = cur.parent === null ? undefined : this.items.get(cur.parent);
    }
    return depth;
  }

  descendantsOf(id: string): string[] {
    const out: string[] = [];
    const visit = (parent: string) => {
      for (const child of this.children(parent)) {
        out.push(child);
        if (this.items.get(child)?.kind === "folder") visit(child);
      }
    };
    visit(id);
    return out;
  }

  serialize(): SerializedForest {
    return {
      items: [...this.items.values()],
      order: [...this.order.entries()].map(([parent, ids]) => [parent ?? "", [...ids]]),
    };
  }

  static deserialize(data: SerializedForest): Forest {
    const forest = new Forest();
    for (const item of data.items) forest.items.set(item.id, { ...item });
    for (const [parent, ids] of data.order) forest.order.set(parent === "" ? null : parent, [...ids]);
    return forest;
  }
}

/** Builds a server forest, ordering siblings by position, folders first on a tie. */
export function forestFromServerItems(items: Item[]): Forest {
  const forest = new Forest();
  const byParent = new Map<string | null, Item[]>();
  for (const item of items) {
    forest.items.set(item.id, { ...item });
    const list = byParent.get(item.parent) ?? [];
    list.push(item);
    byParent.set(item.parent, list);
  }
  const rank = (item: Item) => (item.kind === "folder" ? 0 : 1);
  for (const [parent, list] of byParent) {
    list.sort(
      (a, b) =>
        (a.position ?? 0) - (b.position ?? 0) || rank(a) - rank(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    forest.order.set(parent, list.map((item) => item.id));
  }
  return forest;
}

/** True when the attributes the engine syncs differ. Order and version are not attributes. */
export function attributesDiffer(a: Item, b: Item): boolean {
  return a.title !== b.title || a.url !== b.url || a.parent !== b.parent;
}

export function sameSequence(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * Brings the child lists back in line with the items: each list keeps only the
 * items whose parent it belongs to, in their current order, and any item missing
 * from its parent's list is appended.
 */
export function repairOrder(forest: Forest): void {
  const wanted = new Map<string | null, string[]>();
  for (const [parent, ids] of forest.order) {
    wanted.set(
      parent,
      ids.filter((id, index) => forest.items.get(id)?.parent === parent && ids.indexOf(id) === index),
    );
  }
  for (const item of forest.items.values()) {
    const list = wanted.get(item.parent) ?? [];
    if (!list.includes(item.id)) list.push(item.id);
    wanted.set(item.parent, list);
  }
  forest.order.clear();
  for (const [parent, ids] of wanted) forest.order.set(parent, ids);
}

/** Copy of a forest with item IDs replaced (IDs missing from the map stay). */
export function renameIds(forest: Forest, map: ReadonlyMap<string, string>): Forest {
  const rename = (id: string) => map.get(id) ?? id;
  const out = new Forest();
  for (const item of forest.items.values()) {
    out.items.set(rename(item.id), {
      ...item,
      id: rename(item.id),
      parent: item.parent === null ? null : rename(item.parent),
    });
  }
  for (const [parent, ids] of forest.order) {
    out.order.set(parent === null ? null : rename(parent), ids.map(rename));
  }
  return out;
}
