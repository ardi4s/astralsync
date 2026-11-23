import type { Kind } from "./forest";
import type { LocalNode, LocalTree } from "./localTree";

/** The subset of `browser.bookmarks` this adapter uses, so tests can pass a fake. */
export type BookmarksApi = {
  getSubTree(id: string): Promise<BrowserNode[]>;
  getChildren(id: string): Promise<BrowserNode[]>;
  get(id: string): Promise<BrowserNode[]>;
  create(details: { parentId: string; title: string; url?: string; index?: number }): Promise<BrowserNode>;
  update(id: string, changes: { title?: string; url?: string }): Promise<BrowserNode>;
  move(id: string, destination: { parentId: string; index?: number }): Promise<BrowserNode>;
  remove(id: string): Promise<void>;
};

export type BrowserNode = {
  id: string;
  parentId?: string;
  title: string;
  url?: string;
  type?: "bookmark" | "folder" | "separator";
  children?: BrowserNode[];
};

/** Raised for any attempt to touch a bookmark outside the sync root. Nothing is written. */
export class OutsideRootError extends Error {
  constructor(what: string) {
    super(`Refused to ${what} outside the sync folder.`);
    this.name = "OutsideRootError";
  }
}

function kindOf(node: BrowserNode): LocalNode["kind"] {
  if (node.type === "separator") return "separator";
  if (node.type === "folder") return "folder";
  if (node.url !== undefined) return "bookmark";
  return "folder";
}

/**
 * The browser's bookmarks under one folder. Every write checks first that the
 * item and its destination lie inside that folder: this is the one guard that
 * keeps the sync away from the rest of the user's bookmarks.
 */
export class BrowserLocalTree implements LocalTree {
  /** IDs known to be inside the root, refreshed on every read. */
  private inside = new Set<string>();

  constructor(
    readonly rootId: string,
    private readonly api: BookmarksApi,
  ) {}

  async read(): Promise<LocalNode> {
    const [root] = await this.api.getSubTree(this.rootId);
    if (!root) throw new Error("The sync folder no longer exists.");
    this.inside = new Set();
    const convert = (node: BrowserNode): LocalNode => {
      this.inside.add(node.id);
      const kind = kindOf(node);
      return {
        id: node.id,
        kind,
        title: node.title ?? "",
        url: kind === "bookmark" ? node.url : undefined,
        children: kind === "folder" ? (node.children ?? []).map(convert) : undefined,
      };
    };
    return convert(root);
  }

  async children(id: string): Promise<string[]> {
    await this.assertInside(id, "read a folder");
    return (await this.api.getChildren(id)).map((node) => node.id);
  }

  async createFolder(parentId: string, title: string): Promise<string> {
    await this.assertInside(parentId, "create a folder");
    const node = await this.api.create({ parentId, title });
    this.inside.add(node.id);
    return node.id;
  }

  async createBookmark(parentId: string, title: string, url: string): Promise<string> {
    await this.assertInside(parentId, "create a bookmark");
    const node = await this.api.create({ parentId, title, url });
    this.inside.add(node.id);
    return node.id;
  }

  async update(id: string, changes: { title?: string; url?: string }): Promise<void> {
    await this.assertItem(id, "change a bookmark");
    const patch: { title?: string; url?: string } = {};
    if (changes.title !== undefined) patch.title = changes.title;
    if (changes.url !== undefined) patch.url = changes.url;
    if (patch.title === undefined && patch.url === undefined) return;
    await this.api.update(id, patch);
  }

  async move(id: string, parentId: string, index: number): Promise<void> {
    await this.assertItem(id, "move a bookmark");
    await this.assertInside(parentId, "move a bookmark");
    // Moving down within one folder, Chrome counts the index with the item still in
    // place. The engine itself only ever moves an item to an earlier index (it
    // fills a folder from the top), which every browser treats the same way.
    const [node] = await this.api.get(id);
    let target = index;
    if (node?.parentId === parentId) {
      const siblings = (await this.api.getChildren(parentId)).map((child) => child.id);
      const from = siblings.indexOf(id);
      if (from === index) return;
      if (from !== -1 && from < index) target = index + 1;
    }
    await this.api.move(id, { parentId, index: target });
  }

  async remove(id: string, kind: Kind): Promise<void> {
    await this.assertItem(id, "delete a bookmark");
    if (kind === "folder" && (await this.api.getChildren(id)).length > 0) {
      throw new Error("A folder is deleted only once it is empty.");
    }
    await this.api.remove(id);
    this.inside.delete(id);
  }

  /** The item must be inside the root and not the root itself. */
  private async assertItem(id: string, what: string): Promise<void> {
    if (id === this.rootId) throw new OutsideRootError(what);
    await this.assertInside(id, what);
  }

  /** The folder must be the root or lie below it. Walks up through the browser, so a stale cache cannot widen it. */
  private async assertInside(id: string, what: string): Promise<void> {
    if (id === this.rootId) return;
    let current: string | undefined = id;
    for (let depth = 0; current !== undefined && depth < 64; depth++) {
      if (current === this.rootId) {
        this.inside.add(id);
        return;
      }
      const [node]: BrowserNode[] = await this.api.get(current).catch(() => []);
      current = node?.parentId;
    }
    this.inside.delete(id);
    throw new OutsideRootError(what);
  }
}
