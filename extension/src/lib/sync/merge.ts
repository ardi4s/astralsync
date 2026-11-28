import { Forest, attributesDiffer, sameSequence, type Item } from "./forest";

/**
 * Three-way merge of the browser tree, the vault and the last agreed state.
 *
 * Every item is judged against the cache:
 *   - changed on one side only: that side wins;
 *   - changed on both: the vault wins, except that an edit beats a delete;
 *   - missing on one side but unchanged on the other: it was deleted, and the
 *     delete follows (unless deletions are held back);
 *   - missing on one side but edited on the other: it stays, and is recreated.
 *
 * The result describes one tree both sides can be brought to. Eventual
 * consistency matters more than preserving intent: if a merge is imperfect it is
 * still the same tree everywhere after the next run.
 */

export type MergeInput = {
  /** The tree both sides agreed on at the end of the last successful run. */
  cache: Forest;
  /** The browser tree, translated to server IDs (provisional IDs for new items). */
  local: Forest;
  /** The vault tree. */
  server: Forest;
  /** Mapped items that exist in the browser but are ignored (unsupported URL, duplicate). Never touched. */
  frozen: ReadonlySet<string>;
  /** When false, deletions are held back and the items stay as they are on both sides. */
  applyDeletes: boolean;
};

export type MergeOutput = {
  merged: Forest;
  /** Deleted in the browser; the vault should follow. */
  deleteOnServer: Set<string>;
  /** Deleted in the vault; the browser should follow. */
  deleteLocal: Set<string>;
  /** Deletions that were held back. */
  held: Set<string>;
};

type Origin = "both" | "local" | "server";
type Entry = { id: string; origin: Origin; c?: Item; l?: Item; s?: Item };

/** Both sides changed a field differently: the vault wins. */
function pick<T>(c: T | undefined, l: T, s: T): T {
  if (l === s) return s;
  if (c === undefined) return s;
  if (l === c) return s;
  if (s === c) return l;
  return s;
}

export function merge3(input: MergeInput): MergeOutput {
  const { cache: C, local: L, server: S, frozen } = input;

  const entries = new Map<string, Entry>();
  const remoteDeleted = new Set<string>();
  const localDeleted = new Set<string>();

  const ids = new Set<string>([...C.items.keys(), ...L.items.keys(), ...S.items.keys()]);
  for (const id of ids) {
    if (frozen.has(id)) continue;
    const c = C.get(id);
    const l = L.get(id);
    const s = S.get(id);
    if (!c) {
      if (l && s) entries.set(id, { id, origin: "both", l, s });
      else if (l) entries.set(id, { id, origin: "local", l });
      else if (s) entries.set(id, { id, origin: "server", s });
      continue;
    }
    if (l && s) {
      entries.set(id, { id, origin: "both", c, l, s });
    } else if (l) {
      // Gone from the vault. An edit made here since the last run beats the delete.
      if (attributesDiffer(c, l)) entries.set(id, { id, origin: "local", c, l });
      else remoteDeleted.add(id);
    } else if (s) {
      // Gone from the browser. An edit made in the vault, of any kind, beats the delete.
      if (attributesDiffer(c, s) || s.version > c.version) entries.set(id, { id, origin: "server", c, s });
      else localDeleted.add(id);
    }
  }

  const parentOf = (entry: Entry): string | null => {
    if (entry.origin === "local") return entry.l!.parent;
    if (entry.origin === "server") return entry.s!.parent;
    const s = entry.s!;
    if (s.system !== "") return s.parent;
    return pick<string | null>(entry.c?.parent, entry.l!.parent, s.parent);
  };

  // A folder cannot be deleted while something inside it survives.
  for (let changed = true; changed; ) {
    changed = false;
    for (const entry of [...entries.values()]) {
      const parent = parentOf(entry);
      if (parent === null) continue;
      if (localDeleted.delete(parent)) {
        entries.set(parent, { id: parent, origin: "server", c: C.get(parent), s: S.get(parent) });
        changed = true;
      } else if (remoteDeleted.delete(parent)) {
        entries.set(parent, { id: parent, origin: "local", c: C.get(parent), l: L.get(parent) });
        changed = true;
      }
    }
  }

  const merged = new Forest();
  for (const entry of entries.values()) {
    merged.items.set(entry.id, mergeItem(entry, parentOf(entry)));
  }

  repairParents(merged);
  breakCycles(merged, S);
  orderChildren(merged, C, L, S);

  const held = new Set<string>();
  const deleteOnServer = new Set<string>();
  const deleteLocal = new Set<string>();
  if (input.applyDeletes) {
    for (const id of localDeleted) deleteOnServer.add(id);
    for (const id of remoteDeleted) deleteLocal.add(id);
  } else {
    for (const id of localDeleted) held.add(id);
    for (const id of remoteDeleted) held.add(id);
  }
  return { merged, deleteOnServer, deleteLocal, held };
}

function mergeItem(entry: Entry, parent: string | null): Item {
  if (entry.origin === "local") return { ...entry.l!, parent, position: undefined };
  if (entry.origin === "server") return { ...entry.s!, parent, position: undefined };

  const { c, l, s } = { c: entry.c, l: entry.l!, s: entry.s! };
  const systemFolder = s.system !== "";
  return {
    id: entry.id,
    kind: s.kind,
    parent,
    // System folders belong to the vault: their name and place never change from here.
    title: systemFolder ? s.title : pick(c?.title, l.title, s.title),
    url: pick(c?.url, l.url, s.url),
    version: s.version,
    system: s.system,
  };
}

/** Gives an item whose parent vanished somewhere to live: Stash for a bookmark, the top level for a folder. */
function repairParents(merged: Forest): void {
  const stash = [...merged.items.values()].find((item) => item.system === "stash")?.id ?? null;
  for (const item of [...merged.items.values()]) {
    if (item.parent === null || merged.items.has(item.parent)) continue;
    if (item.kind === "folder") item.parent = null;
    else if (stash !== null) item.parent = stash;
    else merged.items.delete(item.id);
  }
}

/** Concurrent moves can form a loop (A into B in one place, B into A in another). Put the culprit back where the vault has it. */
function breakCycles(merged: Forest, server: Forest): void {
  const inCycle = (start: Item): boolean => {
    const seen = new Set<string>([start.id]);
    let cur: Item | undefined = start;
    while (cur && cur.parent !== null) {
      const next: Item | undefined = merged.items.get(cur.parent);
      if (!next) return false;
      if (seen.has(next.id)) return true;
      seen.add(next.id);
      cur = next;
    }
    return false;
  };

  for (let pass = 0; pass <= merged.items.size; pass++) {
    let fixed = false;
    for (const item of merged.items.values()) {
      if (!inCycle(item)) continue;
      const home = server.get(item.id)?.parent ?? null;
      item.parent = home !== null && merged.items.has(home) && home !== item.parent ? home : null;
      fixed = true;
    }
    if (!fixed) return;
  }
}

function orderChildren(merged: Forest, C: Forest, L: Forest, S: Forest): void {
  const members = new Map<string | null, Set<string>>();
  for (const item of merged.items.values()) {
    const bucket = members.get(item.parent) ?? new Set<string>();
    bucket.add(item.id);
    members.set(item.parent, bucket);
  }
  const parents: Array<string | null> = [null];
  for (const item of merged.items.values()) if (item.kind === "folder") parents.push(item.id);

  for (const parent of parents) {
    const inside = members.get(parent) ?? new Set<string>();
    if (inside.size === 0) {
      merged.order.set(parent, []);
      continue;
    }
    const localSeq = L.children(parent);
    const serverSeq = S.children(parent);
    const cacheSeq = C.children(parent);

    let primary: readonly string[];
    let secondary: readonly string[];
    if (parent !== null && !L.has(parent)) {
      [primary, secondary] = [serverSeq, localSeq];
    } else if (parent !== null && !S.has(parent)) {
      [primary, secondary] = [localSeq, serverSeq];
    } else if (!sameSequence(localSeq, cacheSeq) && sameSequence(serverSeq, cacheSeq)) {
      [primary, secondary] = [localSeq, serverSeq];
    } else {
      [primary, secondary] = [serverSeq, localSeq];
    }

    const result: string[] = [];
    const placed = new Set<string>();
    for (const id of primary) {
      if (inside.has(id) && !placed.has(id)) {
        result.push(id);
        placed.add(id);
      }
    }
    // Items only the other side knows (moved in, or new there) go after their predecessor.
    for (let i = 0; i < secondary.length; i++) {
      const id = secondary[i];
      if (id === undefined || !inside.has(id) || placed.has(id)) continue;
      let at = 0;
      for (let j = i - 1; j >= 0; j--) {
        const before = secondary[j];
        if (before !== undefined && placed.has(before)) {
          at = result.indexOf(before) + 1;
          break;
        }
      }
      result.splice(at, 0, id);
      placed.add(id);
    }
    for (const id of inside) if (!placed.has(id)) result.push(id);
    merged.order.set(parent, result);
  }
}
