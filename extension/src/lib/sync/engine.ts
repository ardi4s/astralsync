import { Forest, repairOrder, renameIds, sameSequence, type Item } from "./forest";
import type { LocalTree } from "./localTree";
import { merge3 } from "./merge";
import { planLocal, planServer, type LocalAction } from "./plan";
import { scanLocal, type IgnoredItem } from "./scan";
import {
  CursorExpiredError,
  DeletionGuardError,
  MAX_OPS_PER_BATCH,
  applyFeed,
  itemsFromSnapshot,
  serverForest,
  type OpResult,
  type ServerApi,
  type SyncOp,
} from "./serverApi";
import type { StateStore, SyncState } from "./state";

/**
 * merge: changes flow both ways.
 * upload: this browser is the source; the vault (and so every other browser) is
 *   brought to it, and changes made elsewhere are undone.
 * download: the vault is the source; changes made in this browser are undone.
 */
export type Strategy = "merge" | "upload" | "download";

/** One planned change, for the preview. It stays in the browser and is never logged. */
export type PreviewItem = {
  /** Where the change happens. */
  side: "vault" | "browser";
  action: "create" | "update" | "move" | "delete" | "reorder";
  kind: "folder" | "bookmark";
  title: string;
};

export type SyncOptions = {
  /** Propagate deletions in both directions. When false they are held back. */
  deletes: boolean;
  strategy?: Strategy;
  /** Plan only: report what would change and write nothing, not even the state. */
  planOnly?: boolean;
  /**
   * The owner approved this run after a failsafe stop: the failsafe is skipped
   * and the vault's deletion guard is told not to refuse it.
   */
  confirmDeletes?: boolean;
  /** Clock for the run marker; tests replace it. */
  now?: () => number;
  /** Identifies this run's operations. Random by default. */
  runId?: string;
  /** Called for every browser item the run writes, so its own events can be recognised. */
  onLocalWrite?: (id: string) => void;
};

export type Counts = { local: number; server: number };

/** A run older than this is not treated as the continuation of an interrupted one. */
export const RESUME_WINDOW_MS = 30 * 60 * 1000;
/** The failsafe stops a run that deletes or adds more than this share of the synced items… */
export const FAILSAFE_RATIO = 0.2;
/** …but never below this many. */
export const FAILSAFE_MINIMUM = 5;

/**
 * The run would delete or add a large part of the bookmarks. Nothing was written.
 * The owner reviews it, then approves once or cancels.
 */
export class FailsafeError extends Error {
  readonly deletes: number;
  readonly additions: number;
  readonly limit: number;
  /** The vault's own guard stopped it, mid-run. */
  readonly fromServer: boolean;

  constructor(deletes: number, additions: number, limit: number, fromServer = false) {
    super(
      fromServer
        ? `The vault refused to delete ${deletes} items without your review.`
        : `This sync would delete ${deletes} and add ${additions} items (the limit is ${limit}). Review it first.`,
    );
    this.name = "FailsafeError";
    this.deletes = deletes;
    this.additions = additions;
    this.limit = limit;
    this.fromServer = fromServer;
  }
}

export function failsafeLimit(items: number): number {
  return Math.max(FAILSAFE_MINIMUM, Math.floor(items * FAILSAFE_RATIO));
}

export type SyncReport = {
  firstRun: boolean;
  /** This run continued one that was interrupted, so the failsafe was not applied again. */
  resumed: boolean;
  /** A full snapshot was fetched instead of the change feed. */
  snapshot: boolean;
  /** Items matched to an existing vault item by URL or folder name. */
  adopted: number;
  created: Counts;
  updated: Counts;
  moved: Counts;
  deleted: Counts;
  reordered: Counts;
  /** Deletions held back because deletions are off. */
  held: number;
  ignored: IgnoredItem[];
  /** Changes the vault refused because the item was edited elsewhere (the edit wins). */
  conflicts: number;
  /** Changes the vault refused as invalid. */
  rejected: number;
  /** Browser writes that failed. */
  localErrors: number;
  /** Items in the tree both sides now share. */
  items: number;
  /** Bookmarks among them. */
  bookmarks: number;
  /** With planOnly: how many changes wait, per side. */
  pending?: Counts;
  /** With planOnly: the changes themselves (at most PREVIEW_LIMIT). */
  preview?: PreviewItem[];
};

export const PREVIEW_LIMIT = 200;

const zero = (): Counts => ({ local: 0, server: 0 });

function emptyReport(firstRun: boolean): SyncReport {
  return {
    firstRun,
    resumed: false,
    snapshot: false,
    adopted: 0,
    created: zero(),
    updated: zero(),
    moved: zero(),
    deleted: zero(),
    reordered: zero(),
    held: 0,
    ignored: [],
    conflicts: 0,
    rejected: 0,
    localErrors: 0,
    items: 0,
    bookmarks: 0,
  };
}

export type SyncDeps = {
  local: LocalTree;
  server: ServerApi;
  store: StateStore;
};

/**
 * One bookmark sync run: read both sides, merge them against the last agreed
 * state, bring the vault and then the browser to the merged tree, and remember it.
 *
 * The remembered state is saved only at the very end, after both sides were
 * written. A run that stops half way therefore leaves the old state, and the
 * next run finds the work already done (new items are matched by URL or folder
 * name instead of being created twice) rather than concluding that something was
 * deleted.
 */
export async function syncBookmarks(deps: SyncDeps, options: SyncOptions): Promise<SyncReport> {
  const { local: tree, server: api, store } = deps;

  const saved = await store.load();
  const state = saved && saved.version === 1 && saved.rootId === tree.rootId ? saved : null;
  const report = emptyReport(state === null);

  // The vault, as of now.
  const pulled = await pullServer(api, state);
  report.snapshot = pulled.snapshot;
  const S = serverForest(pulled.items);

  // The browser, as of now.
  const root = await tree.read();
  const C = state ? Forest.deserialize(state.cache) : new Forest();
  const scan = scanLocal(root, { mapping: state?.mapping ?? {}, server: S, cache: C });
  report.ignored = scan.ignored;
  report.adopted = scan.adopted;

  // A one-way strategy is a merge in which the losing side looks unchanged since
  // the last run: whatever differs is then taken from the winning side, and what
  // only the losing side has is deleted there.
  // A first run is always a plain merge that deletes nothing: neither side has
  // been seen before, so neither may be wiped. The strategy applies from the next run.
  const strategy: Strategy = state === null ? "merge" : (options.strategy ?? "merge");
  const base = strategy === "upload" ? S : strategy === "download" ? scan.local : C;
  const result = merge3({
    cache: base,
    local: scan.local,
    server: S,
    frozen: scan.frozen,
    applyDeletes: state !== null && (options.deletes || strategy !== "merge"),
  });
  report.held = result.held.size;

  if (options.planOnly) {
    const preview = previewPlan(S, scan.local, result.merged, result.deleteOnServer, result.deleteLocal, scan.atRoot);
    report.pending = {
      server: preview.filter((item) => item.side === "vault").length,
      local: preview.filter((item) => item.side === "browser").length,
    };
    report.preview = preview.slice(0, PREVIEW_LIMIT);
    return report;
  }

  // Failsafe: a run that deletes or adds a large part of the tree waits for the
  // owner. It does not apply to a first run (nothing can be deleted then) or to
  // the continuation of an interrupted run that already passed it.
  const now = options.now ?? (() => Date.now());
  const marker = await store.loadRun();
  const deletes = result.deleteOnServer.size + result.deleteLocal.size;
  let additions = 0;
  for (const id of result.merged.items.keys()) {
    if (!S.has(id)) additions += 1;
    if (!scan.local.has(id)) additions += 1;
  }
  const recent = state !== null && marker !== null && now() - marker.startedAt < RESUME_WINDOW_MS;
  if (state !== null && options.confirmDeletes !== true) {
    const synced = [...C.items.values()].filter((item) => item.system === "").length;
    const limit = failsafeLimit(synced);
    // A resumed run may finish what the interrupted run was allowed to do (its
    // remaining work is a part of it), but anything beyond that is asked again.
    const allowedDeletes = recent ? Math.max(limit, marker!.deletes ?? 0) : limit;
    const allowedAdditions = recent ? Math.max(limit, marker!.additions ?? 0) : limit;
    if (deletes > allowedDeletes || additions > allowedAdditions) throw new FailsafeError(deletes, additions, limit);
  }
  report.resumed = recent;

  // From here on the run writes. Mark it, so an interruption is recognised.
  const runId = options.runId ?? randomRunId();
  await store.saveRun({
    runId,
    startedAt: recent ? marker!.startedAt : now(),
    deletes: Math.max(deletes, recent ? (marker!.deletes ?? 0) : 0),
    additions: Math.max(additions, recent ? (marker!.additions ?? 0) : 0),
  });

  // 1. The vault.
  let pushed: Pushed;
  try {
    pushed = await pushToServer(
      api,
      S,
      result.merged,
      result.deleteOnServer,
      runId,
      options.confirmDeletes === true,
      report,
    );
  } catch (error) {
    if (error instanceof DeletionGuardError) throw new FailsafeError(error.deletes, 0, error.limit, true);
    throw error;
  }

  // Browser IDs for items the vault just created.
  const lidOf = new Map(scan.lidOf);
  const mapping: Record<string, string> = { ...scan.mapping };
  for (const [from, to] of pushed.idMap) {
    const lid = lidOf.get(from);
    if (lid !== undefined) {
      lidOf.delete(from);
      lidOf.set(to, lid);
      mapping[lid] = to;
    }
  }
  // What the browser holds, in the same ID space as the merged tree.
  const localNow = renameIds(scan.local, pushed.idMap);
  const deleteLocal = new Set([...result.deleteLocal].map((id) => pushed.idMap.get(id) ?? id));

  // 2. The browser.
  const atRoot = new Set([...scan.atRoot].map((id) => pushed.idMap.get(id) ?? id));
  const actions = planLocal(localNow, pushed.merged, deleteLocal, atRoot);
  const outcome = await executeLocal(actions, tree, lidOf, mapping, report, options.onLocalWrite);

  // 3. Remember.
  const next = buildCache(C, pushed.merged, localNow, result.held, scan.frozen, outcome);
  report.items = next.items.size;
  report.bookmarks = [...next.items.values()].filter((item) => item.kind === "bookmark").length;
  const keep = new Set<string>([...next.items.keys(), ...pulled.items.keys()]);
  for (const lid of Object.keys(mapping)) {
    const sid = mapping[lid];
    if (sid === undefined || !keep.has(sid)) delete mapping[lid];
  }
  const nextState: SyncState = {
    version: 1,
    rootId: tree.rootId,
    cursor: pulled.cursor,
    mirror: [...pulled.items.values()],
    cache: next.serialize(),
    mapping,
  };
  await store.save(nextState);
  await store.saveRun(null);
  return report;
}

function randomRunId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function pullServer(
  api: ServerApi,
  state: SyncState | null,
): Promise<{ items: Map<string, Item>; cursor: number; snapshot: boolean }> {
  if (state) {
    try {
      const items = new Map(state.mirror.map((item) => [item.id, item]));
      let cursor = state.cursor;
      for (;;) {
        const page = await api.changes(cursor);
        applyFeed(items, page.changes);
        const advanced = page.cursor > cursor;
        cursor = page.cursor;
        if (!page.hasMore || !advanced) break;
      }
      return { items, cursor, snapshot: false };
    } catch (error) {
      if (!(error instanceof CursorExpiredError)) throw error;
    }
  }
  const snapshot = await api.snapshot();
  return { items: itemsFromSnapshot(snapshot), cursor: snapshot.cursor, snapshot: true };
}

type Pushed = {
  /** The merged tree as the vault now has it: real IDs, refused changes undone. */
  merged: Forest;
  /** Merged-tree ID -> the ID the vault gave the item it created. */
  idMap: Map<string, string>;
};

type PlainOp = Omit<SyncOp, "clientOpId">;

class Sender {
  private seq = 0;

  constructor(
    private readonly api: ServerApi,
    private readonly runId: string,
    private readonly confirm: boolean,
  ) {}

  /** Sends operations in batches and returns one result per operation, in order. */
  async send(ops: PlainOp[]): Promise<OpResult[]> {
    const results: OpResult[] = [];
    for (let start = 0; start < ops.length; start += MAX_OPS_PER_BATCH) {
      const chunk = ops.slice(start, start + MAX_OPS_PER_BATCH).map((op) => ({
        ...op,
        clientOpId: `${this.runId}-${++this.seq}`,
      }));
      const reply = await this.api.applyOps(chunk, this.confirm);
      if (reply.results.length !== chunk.length) throw new Error("The vault answered with the wrong number of results.");
      results.push(...reply.results);
    }
    return results;
  }
}

async function pushToServer(
  api: ServerApi,
  S: Forest,
  M: Forest,
  deleteOnServer: ReadonlySet<string>,
  runId: string,
  confirm: boolean,
  report: SyncReport,
): Promise<Pushed> {
  const plan = planServer(S, M, deleteOnServer);
  const sender = new Sender(api, runId, confirm);

  const idMap = new Map<string, string>();
  const real = (id: string | null): string => (id === null ? "" : (idMap.get(id) ?? id));
  const failedCreate = new Set<string>();
  const refused = new Set<string>(); // existing items whose change the vault refused
  const versions = new Map<string, number>();
  const reparented = new Map<string, string | null>(); // a create that merged into an item elsewhere
  const restored = new Set<string>(); // deletes the vault refused: the edit wins

  const note = (result: OpResult) => {
    if (result.status === "conflict") report.conflicts += 1;
    else if (result.status === "rejected") report.rejected += 1;
  };

  // Creates, a level of the tree at a time so every parent exists first.
  for (const level of plan.creates) {
    const targets: Item[] = [];
    const ops: PlainOp[] = [];
    for (const id of level) {
      const item = M.get(id)!;
      if (item.parent !== null && failedCreate.has(item.parent)) {
        failedCreate.add(id);
        continue;
      }
      targets.push(item);
      ops.push(
        item.kind === "folder"
          ? { type: "createFolder", name: item.title, parentId: real(item.parent) }
          : { type: "createBookmark", url: item.url, title: item.title, folderId: real(item.parent) },
      );
    }
    const results = await sender.send(ops);
    results.forEach((result, index) => {
      const item = targets[index]!;
      if ((result.status === "applied" || result.status === "merged") && result.id) {
        idMap.set(item.id, result.id);
        versions.set(item.id, result.version ?? 1);
        if (result.status === "applied") report.created.server += 1;
        const wanted = item.parent === null ? null : real(item.parent);
        if (result.parentId !== undefined && result.parentId !== wanted) reparented.set(item.id, result.parentId);
      } else {
        failedCreate.add(item.id);
        note(result);
      }
    });
  }

  // Edits and moves, top-down so a folder is in place before what moves into it.
  const editOps: PlainOp[] = [];
  const editTargets: string[] = [];
  for (const id of plan.edits) {
    const was = S.get(id)!;
    const want = M.get(id)!;
    if (want.parent !== null && failedCreate.has(want.parent)) {
      refused.add(id);
      continue;
    }
    const op: PlainOp = {
      type: want.kind === "folder" ? "updateFolder" : "updateBookmark",
      id,
      baseVersion: was.version,
    };
    if (want.title !== was.title) {
      if (want.kind === "folder") op.name = want.title;
      else op.title = want.title;
    }
    if (want.kind === "bookmark" && want.url !== was.url) op.url = want.url;
    if (want.parent !== was.parent) {
      if (want.kind === "folder") op.parentId = real(want.parent);
      else op.folderId = real(want.parent);
    }
    editOps.push(op);
    editTargets.push(id);
  }
  (await sender.send(editOps)).forEach((result, index) => {
    const id = editTargets[index]!;
    if (result.status === "applied" || result.status === "merged") {
      versions.set(id, result.version ?? versions.get(id) ?? 0);
      if (S.get(id)!.parent !== M.get(id)!.parent) report.moved.server += 1;
      else report.updated.server += 1;
    } else {
      refused.add(id);
      note(result);
    }
  });

  // Deletes: children before parents.
  const deleteOps: PlainOp[] = [];
  const deleteTargets: string[] = [];
  for (const id of plan.deletes) {
    const was = S.get(id)!;
    deleteOps.push({ type: was.kind === "folder" ? "deleteFolder" : "deleteBookmark", id, baseVersion: was.version });
    deleteTargets.push(id);
  }
  (await sender.send(deleteOps)).forEach((result, index) => {
    const id = deleteTargets[index]!;
    if (result.status === "applied" || result.status === "gone") {
      report.deleted.server += 1;
    } else {
      restored.add(id);
      note(result);
    }
  });

  // The merged tree as the vault now has it.
  const done = M.clone();
  for (const id of failedCreate) done.items.delete(id);
  for (const [id, parent] of reparented) {
    const item = done.items.get(id);
    if (item) item.parent = parent;
  }
  // Where the vault refused a change it kept its own version; the browser is brought back to it.
  for (const id of [...refused, ...restored]) {
    const server = S.get(id);
    if (server) done.items.set(id, { ...server, position: undefined });
  }
  for (const [id, version] of versions) {
    const item = done.items.get(id);
    if (item) item.version = version;
  }
  // An item that lost its parent to a failed create or a refused move still needs somewhere to live.
  for (const item of [...done.items.values()]) {
    if (item.parent !== null && !done.items.has(item.parent)) {
      const home = S.get(item.id)?.parent ?? null;
      if (home !== null && done.items.has(home)) item.parent = home;
      else if (item.kind === "folder") item.parent = null;
      else done.items.delete(item.id);
    }
  }
  repairOrder(done);
  const final = renameIds(done, idMap);

  // Order: send a reorder wherever the vault cannot already be in the merged order.
  const reorderOps: PlainOp[] = [];
  const parents: Array<string | null> = [null];
  for (const item of final.items.values()) if (item.kind === "folder") parents.push(item.id);
  for (const parent of parents) {
    const wanted = final.children(parent);
    if (wanted.length === 0) continue;
    const there = S.children(parent).filter((id) => final.get(id)?.parent === parent);
    const arriving = wanted.filter((id) => !there.includes(id));
    const expected = [...there, ...arriving];
    const same = expected.length === wanted.length && expected.every((id, i) => id === wanted[i]);
    if (same && arriving.length === 0) continue;
    reorderOps.push({
      type: "reorder",
      parentId: parent ?? "",
      children: wanted
        .filter((id) => parent !== null || final.get(id)?.kind === "folder")
        .map((id) => ({ type: final.get(id)!.kind, id })),
    });
  }
  for (const result of await sender.send(reorderOps)) {
    if (result.status === "applied") report.reordered.server += result.moved ?? 0;
    else note(result);
  }

  return { merged: final, idMap };
}

type LocalOutcome = {
  failedCreate: Set<string>;
  failedDelete: Set<string>;
  failedAttrs: Set<string>;
};

async function executeLocal(
  actions: LocalAction[],
  tree: LocalTree,
  lidOf: Map<string, string>,
  mapping: Record<string, string>,
  report: SyncReport,
  onWrite?: (id: string) => void,
): Promise<LocalOutcome> {
  const outcome: LocalOutcome = { failedCreate: new Set(), failedDelete: new Set(), failedAttrs: new Set() };
  const parentLid = (parent: string | null): string | undefined => (parent === null ? tree.rootId : lidOf.get(parent));
  const wrote = (id: string) => onWrite?.(id);

  for (const action of actions) {
    try {
      if (action.type === "create") {
        const parent = parentLid(action.parent);
        if (parent === undefined) throw new Error("parent missing");
        const lid =
          action.kind === "folder"
            ? await tree.createFolder(parent, action.title)
            : await tree.createBookmark(parent, action.title, action.url);
        lidOf.set(action.id, lid);
        mapping[lid] = action.id;
        wrote(lid);
        report.created.local += 1;
      } else if (action.type === "edit") {
        const lid = lidOf.get(action.id);
        if (lid === undefined) throw new Error("item missing");
        await tree.update(lid, { title: action.title, url: action.url });
        wrote(lid);
        report.updated.local += 1;
      } else if (action.type === "move") {
        const lid = lidOf.get(action.id);
        const parent = parentLid(action.parent);
        if (lid === undefined || parent === undefined) throw new Error("item missing");
        await tree.move(lid, parent, (await tree.children(parent)).length);
        wrote(lid);
        report.moved.local += 1;
      } else if (action.type === "order") {
        report.reordered.local += await placeChildren(tree, lidOf, action, parentLid, wrote);
      } else {
        const lid = lidOf.get(action.id);
        if (lid === undefined) continue;
        await tree.remove(lid, action.kind);
        wrote(lid);
        lidOf.delete(action.id);
        delete mapping[lid];
        report.deleted.local += 1;
      }
    } catch {
      report.localErrors += 1;
      if (action.type === "create") outcome.failedCreate.add(action.id);
      else if (action.type === "delete") outcome.failedDelete.add(action.id);
      else if (action.type === "edit" || action.type === "move") outcome.failedAttrs.add(action.id);
    }
  }
  return outcome;
}

/** Puts a folder's children in the wanted order. Anything the engine ignores stays, after them. */
async function placeChildren(
  tree: LocalTree,
  lidOf: ReadonlyMap<string, string>,
  action: Extract<LocalAction, { type: "order" }>,
  parentLid: (parent: string | null) => string | undefined,
  wrote: (id: string) => void,
): Promise<number> {
  const parent = parentLid(action.parent);
  if (parent === undefined) return 0;
  const wanted = action.ids.map((id) => lidOf.get(id)).filter((lid): lid is string => lid !== undefined);
  const actual = await tree.children(parent);
  const wantedSet = new Set(wanted);
  const target = [...wanted, ...actual.filter((lid) => !wantedSet.has(lid))];
  const current = [...actual];
  let moved = 0;
  for (let index = 0; index < target.length; index++) {
    const lid = target[index]!;
    if (current[index] === lid) continue;
    await tree.move(lid, parent, index);
    current.splice(current.indexOf(lid), 1);
    current.splice(index, 0, lid);
    wrote(lid);
    moved += 1;
  }
  return moved;
}

/**
 * The tree to remember. It is the merged tree, except where the browser could not
 * be brought to it: remembering what the browser really has keeps the next run
 * from reading a failed write as a deletion or an edit.
 */
function buildCache(
  previous: Forest,
  merged: Forest,
  localNow: Forest,
  held: ReadonlySet<string>,
  frozen: ReadonlySet<string>,
  outcome: LocalOutcome,
): Forest {
  const next = merged.clone();

  for (const id of outcome.failedCreate) {
    for (const below of next.descendantsOf(id)) next.items.delete(below);
    next.items.delete(id);
  }
  for (const id of outcome.failedAttrs) {
    const there = localNow.get(id);
    const item = next.items.get(id);
    if (there && item) next.items.set(id, { ...item, title: there.title, url: there.url, parent: there.parent });
  }
  for (const id of outcome.failedDelete) {
    const old = previous.get(id);
    if (old && !next.items.has(id)) next.items.set(id, { ...old });
  }
  // Held-back deletions and ignored items keep the entry they had.
  for (const id of [...held, ...frozen]) {
    const old = previous.get(id);
    if (old && !next.items.has(id)) next.items.set(id, { ...old });
  }
  repairOrder(next);
  return next;
}

/** What a run would change, without changing it. Reorders count once per folder. */
function previewPlan(
  S: Forest,
  local: Forest,
  merged: Forest,
  deleteOnServer: ReadonlySet<string>,
  deleteLocal: ReadonlySet<string>,
  atRoot: ReadonlySet<string>,
): PreviewItem[] {
  const items: PreviewItem[] = [];
  const titleOf = (id: string | null) => (id === null ? "" : (merged.get(id) ?? S.get(id) ?? local.get(id))?.title ?? "");

  const serverPlan = planServer(S, merged, deleteOnServer);
  for (const level of serverPlan.creates) {
    for (const id of level) items.push({ side: "vault", action: "create", kind: merged.get(id)!.kind, title: titleOf(id) });
  }
  for (const id of serverPlan.edits) {
    const was = S.get(id)!;
    const now = merged.get(id)!;
    items.push({ side: "vault", action: was.parent !== now.parent ? "move" : "update", kind: now.kind, title: now.title });
  }
  for (const id of serverPlan.deletes) items.push({ side: "vault", action: "delete", kind: S.get(id)!.kind, title: S.get(id)!.title });
  const parents: Array<string | null> = [null];
  for (const item of merged.items.values()) if (item.kind === "folder") parents.push(item.id);
  for (const parent of parents) {
    const wanted = merged.children(parent).filter((id) => S.has(id));
    const there = S.children(parent).filter((id) => merged.get(id)?.parent === parent);
    if (wanted.length > 1 && !sameSequence(wanted, there.filter((id) => wanted.includes(id)))) {
      items.push({ side: "vault", action: "reorder", kind: "folder", title: titleOf(parent) });
    }
  }

  for (const action of planLocal(local, merged, deleteLocal, atRoot)) {
    if (action.type === "order") {
      items.push({ side: "browser", action: "reorder", kind: "folder", title: titleOf(action.parent) });
    } else if (action.type === "delete") {
      items.push({ side: "browser", action: "delete", kind: action.kind, title: local.get(action.id)?.title ?? "" });
    } else if (action.type === "create") {
      items.push({ side: "browser", action: "create", kind: action.kind, title: action.title });
    } else {
      const item = merged.get(action.id);
      items.push({
        side: "browser",
        action: action.type === "move" ? "move" : "update",
        kind: item?.kind ?? "bookmark",
        title: item?.title ?? "",
      });
    }
  }
  return items;
}
