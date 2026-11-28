import { forestFromServerItems, type Forest } from "../forest";
import {
  CursorExpiredError,
  DeletionGuardError,
  itemFromBookmark,
  itemFromFolder,
  type FeedChange,
  type FeedPage,
  type OpResult,
  type ServerApi,
  type ServerBookmark,
  type ServerFolder,
  type Snapshot,
  type SyncOp,
} from "../serverApi";
import { isSyncableUrl, normalizeUrl } from "../url";

type Row = {
  id: string;
  kind: "folder" | "bookmark";
  parent: string | null;
  title: string;
  url: string;
  position: number;
  version: number;
  system: string;
  deleted: boolean;
};

const MAX_DEPTH = 8;

/**
 * An in-memory vault that follows the rules of the Go server closely enough to
 * test the engine against: merges on create, edit-wins deletes, tombstones, a
 * change feed with a cursor, replayable operation IDs and the deletion guard.
 */
export class FakeServer {
  rows = new Map<string, Row>();
  private log: Array<{ cursor: number; kind: "folder" | "bookmark"; id: string }> = [];
  private cursor = 0;
  private purgedThrough = 0;
  private next = 0;
  private stored = new Map<string, OpResult>();
  /** How many entries one feed page holds. */
  pageSize = 500;
  /** Number of applyOps calls received, for asserting that nothing was sent. */
  opCalls = 0;
  /** Operations received, in order. */
  received: SyncOp[] = [];
  private fault: { at: number; when: "before" | "after" } | null = null;

  constructor() {
    for (const [index, [system, title]] of (
      [
        ["bar", "Bookmarks bar"],
        ["other", "Other bookmarks"],
        ["stash", "Stash"],
        ["mobile", "Mobile bookmarks"],
      ] as const
    ).entries()) {
      this.rows.set(`sys-${system}`, {
        id: `sys-${system}`,
        kind: "folder",
        parent: null,
        title,
        url: "",
        position: index,
        version: 1,
        system,
        deleted: false,
      });
    }
  }

  get stash(): string {
    return "sys-stash";
  }

  /** Makes the `at`-th next applyOps call fail, before or after the batch is applied. */
  failOps(at: number, when: "before" | "after"): void {
    this.fault = { at: this.opCalls + at, when };
  }

  /** Forget history up to now, as the retention purge does. */
  purgeHistory(): void {
    this.purgedThrough = this.cursor;
    this.log = [];
  }

  api(device: string): ServerApi {
    return {
      snapshot: async () => this.snapshotNow(),
      changes: async (since) => this.feed(since),
      applyOps: async (ops, confirm) => this.applyOps(device, ops, confirm),
    };
  }

  // ---- the dashboard (direct edits, not through sync operations) ----

  addFolder(title: string, parent: string | null = null): string {
    return this.createFolderRow(title, parent);
  }

  addBookmark(title: string, url: string, folder: string = this.stash): string {
    return this.createBookmarkRow(title, url, folder);
  }

  edit(id: string, changes: { title?: string; url?: string; parent?: string | null }): void {
    const row = this.live(id);
    if (changes.title !== undefined) row.title = changes.title;
    if (changes.url !== undefined) row.url = changes.url;
    if (changes.parent !== undefined) {
      row.parent = changes.parent;
      row.position = this.nextPosition(changes.parent);
    }
    row.version += 1;
    this.record(row);
  }

  /** A change that bumps the version only, like editing tags or notes. */
  touch(id: string): void {
    const row = this.live(id);
    row.version += 1;
    this.record(row);
  }

  remove(id: string): void {
    const row = this.live(id);
    if (row.kind === "folder") {
      for (const child of [...this.rows.values()].filter((r) => !r.deleted && r.parent === id)) this.remove(child.id);
    }
    row.deleted = true;
    row.version += 1;
    this.record(row);
  }

  reorder(parent: string | null, ids: string[]): void {
    ids.forEach((id, index) => {
      const row = this.live(id);
      if (row.parent === parent && row.position !== index) {
        row.position = index;
        this.record(row);
      }
    });
  }

  // ---- reading ----

  liveRows(): Row[] {
    return [...this.rows.values()].filter((row) => !row.deleted);
  }

  /** The vault as a tree, in the order every device sees. */
  forest(): Forest {
    return forestFromServerItems(
      this.liveRows().map((row) =>
        row.kind === "folder" ? itemFromFolder(this.folder(row)) : itemFromBookmark(this.bookmark(row)),
      ),
    );
  }

  /** The vault's own state, reduced to a comparable string. */
  shape(): string {
    return shapeOf(this.forest());
  }

  // ---- the API ----

  private liveRow(id: string): Row | undefined {
    const row = this.rows.get(id);
    return row && !row.deleted ? row : undefined;
  }

  private live(id: string): Row {
    const row = this.rows.get(id);
    if (!row || row.deleted) throw new Error(`no live item ${id}`);
    return row;
  }

  private folder(row: Row): ServerFolder {
    return {
      id: row.id,
      name: row.title,
      parentId: row.parent,
      systemKind: row.system === "" ? "custom" : row.system,
      position: row.position,
      version: row.version,
    };
  }

  private bookmark(row: Row): ServerBookmark {
    return {
      id: row.id,
      title: row.title,
      url: row.url,
      folderId: row.parent ?? this.stash,
      position: row.position,
      version: row.version,
    };
  }

  private record(row: Row): void {
    this.cursor += 1;
    this.log.push({ cursor: this.cursor, kind: row.kind, id: row.id });
  }

  private nextPosition(parent: string | null): number {
    let max = -1;
    for (const row of this.rows.values()) if (!row.deleted && row.parent === parent) max = Math.max(max, row.position);
    return max + 1;
  }

  private snapshotNow(): Snapshot {
    const live = this.liveRows();
    return {
      folders: live.filter((r) => r.kind === "folder").map((r) => this.folder(r)),
      bookmarks: live.filter((r) => r.kind === "bookmark").map((r) => this.bookmark(r)),
      cursor: Math.max(this.cursor, this.purgedThrough),
    };
  }

  private feed(since: number): FeedPage {
    if (since < this.purgedThrough) throw new CursorExpiredError();
    const entries = this.log.filter((entry) => entry.cursor > since);
    const page = entries.slice(0, this.pageSize);
    const lastIndex = new Map<string, number>();
    page.forEach((entry, index) => lastIndex.set(`${entry.kind}/${entry.id}`, index));
    const changes: FeedChange[] = [];
    page.forEach((entry, index) => {
      if (lastIndex.get(`${entry.kind}/${entry.id}`) !== index) return;
      const row = this.rows.get(entry.id)!;
      const change: FeedChange = {
        cursor: entry.cursor,
        entityType: entry.kind,
        entityId: entry.id,
        operation: row.deleted ? "delete" : "upsert",
        version: row.version,
      };
      if (!row.deleted) {
        if (entry.kind === "folder") change.folder = this.folder(row);
        else change.bookmark = this.bookmark(row);
      }
      changes.push(change);
    });
    return {
      changes,
      cursor: page.length > 0 ? page[page.length - 1]!.cursor : since,
      hasMore: entries.length > page.length,
    };
  }

  private applyOps(device: string, ops: SyncOp[], confirm: boolean) {
    this.opCalls += 1;
    const fault = this.fault && this.fault.at === this.opCalls ? this.fault : null;
    if (fault?.when === "before") {
      this.fault = null;
      throw new Error("network down");
    }

    const fresh = ops.filter((op) => !this.stored.has(`${device}/${op.clientOpId}`));
    if (!confirm) {
      const deletes = fresh.filter((op) => op.type === "deleteBookmark" || op.type === "deleteFolder").length;
      const live = this.liveRows();
      const total = live.filter((r) => r.kind === "bookmark" || r.system === "").length;
      const limit = Math.max(5, Math.floor(total / 5));
      if (deletes > limit) throw new DeletionGuardError(deletes, limit);
    }

    const results: OpResult[] = [];
    for (const op of ops) {
      const key = `${device}/${op.clientOpId}`;
      const prior = this.stored.get(key);
      if (prior) {
        results.push({ ...prior, replayed: true });
        continue;
      }
      this.received.push(op);
      const result = { ...this.applyOne(op), clientOpId: op.clientOpId };
      this.stored.set(key, result);
      results.push(result);
    }

    if (fault?.when === "after") {
      this.fault = null;
      throw new Error("network down after the batch was applied");
    }
    return { results, cursor: Math.max(this.cursor, this.purgedThrough) };
  }

  private applied(row: Row, extra: Partial<OpResult> = {}): OpResult {
    return {
      clientOpId: "",
      status: "applied",
      id: row.id,
      version: row.version,
      parentId: row.kind === "bookmark" ? (row.parent ?? this.stash) : row.parent,
      position: row.position,
      ...extra,
    };
  }

  private rejected(message: string, status: OpResult["status"] = "rejected", id?: string): OpResult {
    return { clientOpId: "", status, id, message };
  }

  private depthOf(id: string | null): number {
    let depth = 0;
    let cur = id === null ? undefined : this.rows.get(id);
    while (cur && depth <= 20) {
      depth += 1;
      cur = cur.parent === null ? undefined : this.rows.get(cur.parent);
    }
    return depth;
  }

  private heightOf(id: string): number {
    let best = 0;
    for (const row of this.rows.values()) if (!row.deleted && row.parent === id && row.kind === "folder") best = Math.max(best, this.heightOf(row.id));
    return best + 1;
  }

  private siblingFolder(parent: string | null, title: string, except?: string): Row | undefined {
    return this.liveRows().find(
      (row) => row.kind === "folder" && row.id !== except && row.parent === parent && row.title.trim().toLowerCase() === title.trim().toLowerCase(),
    );
  }

  private createFolderRow(title: string, parent: string | null): string {
    const row: Row = {
      id: `s${++this.next}`,
      kind: "folder",
      parent,
      title: title.trim(),
      url: "",
      position: this.nextPosition(parent),
      version: 1,
      system: "",
      deleted: false,
    };
    this.rows.set(row.id, row);
    this.record(row);
    return row.id;
  }

  private createBookmarkRow(title: string, url: string, folder: string): string {
    const row: Row = {
      id: `s${++this.next}`,
      kind: "bookmark",
      parent: folder,
      title,
      url,
      position: this.nextPosition(folder),
      version: 1,
      system: "",
      deleted: false,
    };
    this.rows.set(row.id, row);
    this.record(row);
    return row.id;
  }

  private findByUrl(url: string, except?: string): Row | undefined {
    const wanted = normalizeUrl(url);
    return this.liveRows().find((row) => row.kind === "bookmark" && row.id !== except && normalizeUrl(row.url) === wanted);
  }

  private applyOne(op: SyncOp): OpResult {
    const row = op.id ? this.rows.get(op.id) : undefined;
    const alive = row && !row.deleted ? row : undefined;
    switch (op.type) {
      case "createFolder": {
        const parent = op.parentId === undefined || op.parentId === "" ? null : op.parentId;
        if (parent !== null && !this.liveRow(parent)) return this.rejected("not found", "gone");
        if (parent !== null && this.depthOf(parent) + 1 > MAX_DEPTH) return this.rejected("too deep");
        const same = this.siblingFolder(parent, op.name ?? "");
        if (same) return this.applied(same, { status: "merged" });
        return this.applied(this.rows.get(this.createFolderRow(op.name ?? "", parent))!, { created: true });
      }
      case "updateFolder": {
        if (!alive) return this.rejected("not found", "gone", op.id);
        const stale = op.baseVersion !== undefined && op.baseVersion < alive.version;
        let parent = alive.parent;
        if (op.parentId !== undefined) parent = op.parentId === "" ? null : op.parentId;
        const title = op.name !== undefined ? op.name.trim() : alive.title;
        const renamed = title !== alive.title;
        const moved = parent !== alive.parent;
        if ((renamed || moved) && alive.system !== "") return this.rejected("system folders cannot be renamed or moved", "rejected", alive.id);
        if (moved && parent !== null) {
          const target = this.rows.get(parent);
          if (!target || target.deleted) return this.rejected("not found", "gone", alive.id);
          for (let cur: Row | undefined = target; cur; cur = cur.parent === null ? undefined : this.rows.get(cur.parent)) {
            if (cur.id === alive.id) return this.rejected("loop", "rejected", alive.id);
          }
          if (this.depthOf(parent) + this.heightOf(alive.id) > MAX_DEPTH) return this.rejected("too deep", "rejected", alive.id);
        }
        if ((renamed || moved) && this.siblingFolder(parent, title, alive.id)) return this.rejected("name taken", "conflict", alive.id);
        if (renamed || moved) {
          alive.title = title;
          alive.parent = parent;
          alive.version += 1;
          this.record(alive);
        }
        return this.applied(alive, { stale });
      }
      case "deleteFolder": {
        if (!alive) return { clientOpId: "", status: "applied", id: op.id, message: "already deleted" };
        if (op.baseVersion !== undefined && op.baseVersion < alive.version)
          return { clientOpId: "", status: "conflict", id: alive.id, version: alive.version, message: "changed elsewhere" };
        if (alive.system !== "") return this.rejected("system folders cannot be deleted", "rejected", alive.id);
        for (const child of this.liveRows().filter((r) => r.parent === alive.id)) {
          child.parent = this.stash;
          child.position = this.nextPosition(this.stash);
          if (child.kind === "folder") {
            let title = child.title;
            for (let n = 2; this.siblingFolder(this.stash, title, child.id); n++) title = `${child.title} (${n})`;
            child.title = title;
          }
          child.version += 1;
          this.record(child);
        }
        alive.deleted = true;
        alive.version += 1;
        this.record(alive);
        return { clientOpId: "", status: "applied", id: alive.id, version: alive.version };
      }
      case "createBookmark": {
        if (!isSyncableUrl(op.url)) return this.rejected("invalid url");
        const same = this.findByUrl(op.url);
        if (same) return this.applied(same, { status: "merged" });
        const folder = op.folderId === undefined || op.folderId === "" ? this.stash : op.folderId;
        const target = this.rows.get(folder);
        if (!target || target.deleted) return this.rejected("not found", "gone");
        const title = (op.title ?? "").trim() || new URL(op.url).host;
        return this.applied(this.rows.get(this.createBookmarkRow(title, op.url, folder))!, { created: true });
      }
      case "updateBookmark": {
        if (!alive) return this.rejected("not found", "gone", op.id);
        const stale = op.baseVersion !== undefined && op.baseVersion < alive.version;
        if (op.url !== undefined) {
          if (!isSyncableUrl(op.url)) return this.rejected("invalid url", "rejected", alive.id);
          if (this.findByUrl(op.url, alive.id)) return this.rejected("url exists", "conflict", alive.id);
        }
        let edited = false;
        if (op.title !== undefined && op.title.trim() !== alive.title) {
          alive.title = op.title.trim() || new URL(alive.url).host;
          edited = true;
        }
        if (op.url !== undefined && op.url !== alive.url) {
          alive.url = op.url;
          edited = true;
        }
        if (op.folderId !== undefined) {
          const folder = op.folderId === "" ? this.stash : op.folderId;
          const target = this.rows.get(folder);
          if (!target || target.deleted) return this.rejected("not found", "gone", alive.id);
          if (folder !== alive.parent) {
            alive.parent = folder;
            alive.position = this.nextPosition(folder);
            edited = true;
          }
        }
        if (edited) {
          alive.version += 1;
          this.record(alive);
        }
        return this.applied(alive, { stale });
      }
      case "deleteBookmark": {
        if (!alive) return { clientOpId: "", status: "applied", id: op.id, message: "already deleted" };
        if (op.baseVersion !== undefined && op.baseVersion < alive.version)
          return { clientOpId: "", status: "conflict", id: alive.id, version: alive.version, message: "changed elsewhere" };
        alive.deleted = true;
        alive.version += 1;
        this.record(alive);
        return { clientOpId: "", status: "applied", id: alive.id, version: alive.version };
      }
      case "reorder": {
        const parent = op.parentId === undefined || op.parentId === "" ? null : op.parentId;
        if (parent !== null && !this.liveRow(parent)) return this.rejected("not found", "gone");
        let moved = 0;
        (op.children ?? []).forEach((child, index) => {
          const target = this.rows.get(child.id);
          if (!target || target.deleted || target.parent !== parent || target.kind !== child.type) return;
          if (target.kind === "bookmark" && parent === null) return;
          if (target.position === index) return;
          target.position = index;
          this.record(target);
          moved += 1;
        });
        return { clientOpId: "", status: "applied", moved };
      }
    }
  }
}

/** "stash{a|https://a,b|https://b},docs{}" for a forest, ignoring IDs and versions. */
export function shapeOf(forest: Forest, parent: string | null = null): string {
  return forest
    .children(parent)
    .map((id) => {
      const item = forest.get(id)!;
      return item.kind === "folder" ? `${item.title}{${shapeOf(forest, id)}}` : `${item.title}|${item.url}`;
    })
    .join(",");
}
