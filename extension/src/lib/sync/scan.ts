import { Forest, type Item } from "./forest";
import type { LocalNode } from "./localTree";
import { isSyncableUrl, normalizeUrl } from "./url";

export type IgnoreReason =
  | "separator"
  | "unsupported-url"
  | "duplicate-url"
  | "duplicate-folder"
  | "inside-ignored-folder"
  | "no-stash";

/** An item the engine leaves alone. It carries only the browser's own ID, never a title or URL. */
export type IgnoredItem = { id: string; reason: IgnoreReason };

export type ScanInput = {
  /** Browser ID -> server ID, from earlier runs. */
  mapping: Record<string, string>;
  server: Forest;
  cache: Forest;
};

export type ScanResult = {
  /** The browser tree in the server's ID space. Items the vault has never seen get `L:<browser id>`. */
  local: Forest;
  /** Browser ID -> ID in `local`, for every synced item. */
  sidOf: Map<string, string>;
  /** ID in `local` -> browser ID. */
  lidOf: Map<string, string>;
  /** The mapping after dropping stale entries and adding matches made by name or URL. */
  mapping: Record<string, string>;
  /** Synced items that exist in the browser but are ignored: never deleted, never changed. */
  frozen: Set<string>;
  ignored: IgnoredItem[];
  /** Items matched to an existing vault item by URL or folder name. */
  adopted: number;
  /** Bookmarks that sit directly in the sync root. They belong in Stash and must be moved there. */
  atRoot: Set<string>;
};

type Info = {
  node: LocalNode;
  /** Browser ID of the parent; the root's ID for top-level items. */
  parent: string;
  inRoot: boolean;
};

export const PROVISIONAL = "L:";

export function isProvisional(id: string): boolean {
  return id.startsWith(PROVISIONAL);
}

function folderKey(parent: string, title: string): string {
  return `${parent}\u0000${title.trim().toLowerCase()}`;
}

export function scanLocal(root: LocalNode, input: ScanInput): ScanResult {
  const { server, cache } = input;

  // Flatten the tree, parents before children.
  const infos: Info[] = [];
  const walk = (node: LocalNode) => {
    for (const child of node.children ?? []) {
      infos.push({ node: child, parent: node.id, inRoot: node.id === root.id });
      if (child.kind === "folder") walk(child);
    }
  };
  walk(root);

  // A mapping is only good while the vault (or the cache) still knows the item,
  // and only one browser item may use it.
  const mapping: Record<string, string> = {};
  const claimed = new Set<string>();
  for (const info of infos) {
    const sid = input.mapping[info.node.id];
    if (sid === undefined || claimed.has(sid)) continue;
    if (!server.has(sid) && !cache.has(sid)) continue;
    mapping[info.node.id] = sid;
    claimed.add(sid);
  }

  const ignored = new Map<string, IgnoreReason>();
  for (const info of infos) if (info.node.kind === "separator") ignored.set(info.node.id, "separator");

  // Two folders with one name under one parent cannot both be synced; the one already mapped stays.
  const folderGroups = new Map<string, Info[]>();
  for (const info of infos) {
    if (info.node.kind !== "folder") continue;
    const key = folderKey(info.parent, info.node.title);
    const group = folderGroups.get(key) ?? [];
    group.push(info);
    folderGroups.set(key, group);
  }
  for (const group of folderGroups.values()) {
    if (group.length < 2) continue;
    const winner = group.find((info) => mapping[info.node.id] !== undefined) ?? group[0];
    for (const info of group) if (info !== winner) ignored.set(info.node.id, "duplicate-folder");
  }
  // Ignoring a folder ignores everything inside it. Parents come first, so one pass is enough.
  for (const info of infos) {
    if (!ignored.has(info.node.id) && ignored.has(info.parent)) ignored.set(info.node.id, "inside-ignored-folder");
  }

  // The same address twice cannot both be synced; the one already mapped stays.
  const urlGroups = new Map<string, Info[]>();
  for (const info of infos) {
    if (info.node.kind !== "bookmark" || ignored.has(info.node.id)) continue;
    if (!isSyncableUrl(info.node.url)) {
      ignored.set(info.node.id, "unsupported-url");
      continue;
    }
    const key = normalizeUrl(info.node.url);
    const group = urlGroups.get(key) ?? [];
    group.push(info);
    urlGroups.set(key, group);
  }
  for (const group of urlGroups.values()) {
    if (group.length < 2) continue;
    const winner = group.find((info) => mapping[info.node.id] !== undefined) ?? group[0];
    for (const info of group) if (info !== winner) ignored.set(info.node.id, "duplicate-url");
  }

  // Match items the vault already has, by URL (bookmarks) or by name under a matched parent (folders).
  const unclaimedByUrl = new Map<string, string>();
  const unclaimedFolders = new Map<string, string>();
  for (const item of server.items.values()) {
    if (claimed.has(item.id)) continue;
    if (item.kind === "bookmark") unclaimedByUrl.set(normalizeUrl(item.url), item.id);
    else unclaimedFolders.set(folderKey(item.parent ?? "", item.title), item.id);
  }
  const sidOf = new Map<string, string>();
  let adopted = 0;
  for (const info of infos) {
    const lid = info.node.id;
    if (ignored.has(lid)) continue;
    let sid = mapping[lid];
    if (sid === undefined) {
      let found: string | undefined;
      if (info.node.kind === "bookmark") {
        found = unclaimedByUrl.get(normalizeUrl(info.node.url ?? ""));
      } else {
        const parentSid = info.inRoot ? "" : sidOf.get(info.parent);
        if (parentSid !== undefined && !isProvisional(parentSid)) {
          found = unclaimedFolders.get(folderKey(parentSid, info.node.title));
        }
      }
      if (found !== undefined && !claimed.has(found)) {
        sid = found;
        mapping[lid] = sid;
        claimed.add(sid);
        adopted += 1;
      }
    }
    sidOf.set(lid, sid ?? `${PROVISIONAL}${lid}`);
  }

  // Build the browser tree in the server's ID space.
  const stash = [...server.items.values(), ...cache.items.values()].find((item) => item.system === "stash")?.id ?? null;
  const local = new Forest();
  const rootBookmarks: Item[] = [];
  const frozen = new Set<string>();
  const atRoot = new Set<string>();
  const ignoredList: IgnoredItem[] = [];

  for (const info of infos) {
    const lid = info.node.id;
    const reason = ignored.get(lid);
    if (reason) {
      ignoredList.push({ id: lid, reason });
      if (mapping[lid] !== undefined) frozen.add(mapping[lid]);
      continue;
    }
    const isFolder = info.node.kind === "folder";
    if (info.inRoot && !isFolder && stash === null) {
      ignoredList.push({ id: lid, reason: "no-stash" });
      continue;
    }

    const sid = sidOf.get(lid)!;
    const known = server.get(sid) ?? cache.get(sid);
    let url = isFolder ? "" : (info.node.url ?? "");
    // The same address spelled differently (a trailing slash) is not a change.
    if (!isFolder && known?.kind === "bookmark" && normalizeUrl(known.url) === normalizeUrl(url)) url = known.url;

    const item: Item = {
      id: sid,
      kind: isFolder ? "folder" : "bookmark",
      parent: info.inRoot ? (isFolder ? null : stash) : (sidOf.get(info.parent) ?? null),
      title: info.node.title,
      url,
      version: known?.version ?? 0,
      system: known?.system ?? "",
    };
    if (info.inRoot && !isFolder) {
      rootBookmarks.push(item);
      atRoot.add(sid);
    } else {
      local.add(item);
    }
  }
  // A bookmark placed straight in the root belongs in Stash, after what Stash already holds.
  for (const item of rootBookmarks) local.add(item);

  const lidOf = new Map<string, string>();
  for (const [lid, sid] of sidOf) if (local.has(sid)) lidOf.set(sid, lid);

  return { local, sidOf, lidOf, mapping, frozen, ignored: ignoredList, adopted, atRoot };
}
