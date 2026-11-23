import { forestFromServerItems, type Forest, type Item } from "./forest";

/** The part of the vault API the sync engine uses. */

export type ServerFolder = {
  id: string;
  name: string;
  parentId: string | null;
  systemKind: string;
  position: number;
  version: number;
};

export type ServerBookmark = {
  id: string;
  title: string;
  url: string;
  folderId: string;
  position: number;
  version: number;
};

export type Snapshot = {
  folders: ServerFolder[];
  bookmarks: ServerBookmark[];
  cursor: number;
};

export type FeedChange = {
  cursor: number;
  entityType: "folder" | "bookmark";
  entityId: string;
  operation: "upsert" | "delete";
  version: number;
  folder?: ServerFolder;
  bookmark?: ServerBookmark;
};

export type FeedPage = {
  changes: FeedChange[];
  cursor: number;
  hasMore: boolean;
};

export type OpType =
  | "createFolder"
  | "updateFolder"
  | "deleteFolder"
  | "createBookmark"
  | "updateBookmark"
  | "deleteBookmark"
  | "reorder";

export type SyncOp = {
  clientOpId: string;
  type: OpType;
  id?: string;
  baseVersion?: number;
  name?: string;
  title?: string;
  url?: string;
  /** A folder's parent; "" is the top level. For reorder, the folder whose children are listed. */
  parentId?: string;
  /** A bookmark's folder. */
  folderId?: string;
  children?: Array<{ type: "folder" | "bookmark"; id: string }>;
};

export type OpStatus = "applied" | "merged" | "conflict" | "rejected" | "gone";

export type OpResult = {
  clientOpId: string;
  status: OpStatus;
  id?: string;
  version?: number;
  parentId?: string | null;
  position?: number;
  created?: boolean;
  /** Children a reorder repositioned. */
  moved?: number;
  stale?: boolean;
  message?: string;
  replayed?: boolean;
};

export type OpsReply = { results: OpResult[]; cursor: number };

/** Thrown when the vault refuses a batch that deletes too much without confirmation. */
export class DeletionGuardError extends Error {
  readonly deletes: number;
  readonly limit: number;

  constructor(deletes: number, limit: number) {
    super(`The vault refused ${deletes} deletions at once (limit ${limit}).`);
    this.name = "DeletionGuardError";
    this.deletes = deletes;
    this.limit = limit;
  }
}

/** The cursor is older than the vault's retained history; fetch a snapshot. */
export class CursorExpiredError extends Error {
  constructor() {
    super("The change history no longer reaches this device's cursor.");
    this.name = "CursorExpiredError";
  }
}

export interface ServerApi {
  snapshot(): Promise<Snapshot>;
  /** Throws CursorExpiredError when `since` is older than the retained history. */
  changes(since: number): Promise<FeedPage>;
  /** Throws DeletionGuardError when the batch deletes too much and `confirm` is false. */
  applyOps(ops: SyncOp[], confirm: boolean): Promise<OpsReply>;
}

export const MAX_OPS_PER_BATCH = 200;

export function itemFromFolder(folder: ServerFolder): Item {
  return {
    id: folder.id,
    kind: "folder",
    parent: folder.parentId,
    title: folder.name,
    url: "",
    version: folder.version,
    system: folder.systemKind === "custom" ? "" : folder.systemKind,
    position: folder.position,
  };
}

export function itemFromBookmark(bookmark: ServerBookmark): Item {
  return {
    id: bookmark.id,
    kind: "bookmark",
    parent: bookmark.folderId,
    title: bookmark.title,
    url: bookmark.url,
    version: bookmark.version,
    system: "",
    position: bookmark.position,
  };
}

export function itemsFromSnapshot(snapshot: Snapshot): Map<string, Item> {
  const items = new Map<string, Item>();
  for (const folder of snapshot.folders) items.set(folder.id, itemFromFolder(folder));
  for (const bookmark of snapshot.bookmarks) items.set(bookmark.id, itemFromBookmark(bookmark));
  return items;
}

/** Applies one feed page to the known server items. */
export function applyFeed(items: Map<string, Item>, changes: FeedChange[]): void {
  for (const change of changes) {
    if (change.operation === "delete") {
      items.delete(change.entityId);
    } else if (change.folder) {
      items.set(change.entityId, itemFromFolder(change.folder));
    } else if (change.bookmark) {
      items.set(change.entityId, itemFromBookmark(change.bookmark));
    }
  }
}

export function serverForest(items: Map<string, Item>): Forest {
  return forestFromServerItems([...items.values()]);
}

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** The vault over HTTP, authenticated with the device key. */
export class HttpServerApi implements ServerApi {
  private readonly base: string;
  private readonly token: string;
  private readonly fetcher: typeof fetch;

  constructor(base: string, token: string, fetcher: typeof fetch = (...args) => fetch(...args)) {
    this.base = base.replace(/\/+$/, "");
    this.token = token;
    this.fetcher = fetcher;
  }

  snapshot(): Promise<Snapshot> {
    return this.request<Snapshot>("/api/sync/snapshot");
  }

  async changes(since: number): Promise<FeedPage> {
    try {
      return await this.request<FeedPage>(`/api/sync/changes?since=${since}`);
    } catch (error) {
      if (error instanceof HttpError && error.status === 410) throw new CursorExpiredError();
      throw error;
    }
  }

  async applyOps(ops: SyncOp[], confirm: boolean): Promise<OpsReply> {
    try {
      return await this.request<OpsReply>("/api/sync/ops", {
        method: "POST",
        body: JSON.stringify({ ops, confirm }),
      });
    } catch (error) {
      if (error instanceof HttpError && error.code === "deletion_guard") {
        const details = (error.details ?? {}) as { deletes?: number; limit?: number };
        throw new DeletionGuardError(details.deletes ?? 0, details.limit ?? 0);
      }
      throw error;
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await this.fetcher(`${this.base}${path}`, {
      ...init,
      headers: {
        accept: "application/json",
        ...(init.body ? { "content-type": "application/json" } : {}),
        authorization: `Bearer ${this.token}`,
      },
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { code?: string; message?: string; details?: unknown };
      } | null;
      throw new HttpError(
        response.status,
        payload?.error?.code ?? "",
        response.status === 401
          ? "Device token rejected. Pair this browser again."
          : (payload?.error?.message ?? `Server returned ${response.status}.`),
        payload?.error?.details,
      );
    }
    return (await response.json()) as T;
  }
}
