import { attributesDiffer, sameSequence, type Forest, type Kind } from "./forest";

/** What has to change in the vault to reach the merged tree. */
export type ServerPlan = {
  /** Merged items the vault does not have, parents before children, grouped by depth. */
  creates: string[][];
  /** Items the vault has whose title, URL or parent differ. */
  edits: string[];
  /** Items to delete, bookmarks first and folders deepest first. */
  deletes: string[];
};

export function planServer(server: Forest, merged: Forest, deleteOnServer: ReadonlySet<string>): ServerPlan {
  const creates: string[][] = [];
  const edits: string[] = [];
  const level = new Map<string, number>();

  for (const item of merged.walk()) {
    if (!server.has(item.id)) {
      const parentLevel = item.parent === null ? undefined : level.get(item.parent);
      const depth = parentLevel === undefined ? 0 : parentLevel + 1;
      level.set(item.id, depth);
      (creates[depth] ??= []).push(item.id);
    } else if (attributesDiffer(server.get(item.id)!, item)) {
      edits.push(item.id);
    }
  }

  const doomed = [...deleteOnServer].filter((id) => server.has(id));
  const bookmarks = doomed.filter((id) => server.get(id)!.kind === "bookmark");
  const folders = doomed
    .filter((id) => server.get(id)!.kind === "folder")
    .sort((a, b) => server.depth(b) - server.depth(a));
  return { creates: creates.filter(Boolean), edits, deletes: [...bookmarks, ...folders] };
}

/** One change to make in the browser. IDs are in the server's ID space. */
export type LocalAction =
  | { type: "create"; id: string; kind: Kind; parent: string | null; title: string; url: string }
  | { type: "edit"; id: string; title?: string; url?: string }
  | { type: "move"; id: string; parent: string | null }
  | { type: "order"; parent: string | null; ids: string[] }
  | { type: "delete"; id: string; kind: Kind };

export function planLocal(
  local: Forest,
  merged: Forest,
  deleteLocal: ReadonlySet<string>,
  /** Bookmarks sitting in the sync root that must move into their folder. */
  misplaced: ReadonlySet<string> = new Set(),
): LocalAction[] {
  const actions: LocalAction[] = [];

  for (const item of merged.walk()) {
    const there = local.get(item.id);
    if (!there) {
      actions.push({ type: "create", id: item.id, kind: item.kind, parent: item.parent, title: item.title, url: item.url });
      continue;
    }
    if (there.parent !== item.parent || misplaced.has(item.id)) {
      actions.push({ type: "move", id: item.id, parent: item.parent });
    }
    const edit: LocalAction = { type: "edit", id: item.id };
    if (there.title !== item.title) edit.title = item.title;
    if (item.kind === "bookmark" && there.url !== item.url) edit.url = item.url;
    if (edit.title !== undefined || edit.url !== undefined) actions.push(edit);
  }

  // Order: compare what a folder will hold after the moves with the merged order.
  const parents: Array<string | null> = [null];
  for (const item of merged.items.values()) if (item.kind === "folder") parents.push(item.id);
  for (const parent of parents) {
    const wanted = merged.children(parent);
    if (wanted.length === 0) continue;
    const staying = local.children(parent).filter((id) => merged.get(id)?.parent === parent && !misplaced.has(id));
    const arriving = wanted.filter((id) => !staying.includes(id));
    const expected = [...staying, ...arriving];
    if (!sameSequence(expected, wanted)) actions.push({ type: "order", parent, ids: wanted });
  }

  const doomed = [...deleteLocal].filter((id) => local.has(id));
  const bookmarks = doomed.filter((id) => local.get(id)!.kind === "bookmark");
  const folders = doomed
    .filter((id) => local.get(id)!.kind === "folder")
    .sort((a, b) => local.depth(b) - local.depth(a));
  for (const id of [...bookmarks, ...folders]) actions.push({ type: "delete", id, kind: local.get(id)!.kind });
  return actions;
}
