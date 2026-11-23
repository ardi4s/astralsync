import type { Kind } from "../forest";
import type { LocalNode, LocalTree } from "../localTree";

type Node = {
  id: string;
  kind: Kind;
  title: string;
  url: string;
  parent: string | null;
  children: string[];
};

/**
 * An in-memory browser bookmark tree under a sync root. It is also the "user":
 * its methods are the edits a person makes.
 */
export class FakeLocal implements LocalTree {
  private nodes = new Map<string, Node>();
  private next = 0;
  /** Number of writes the engine made. */
  writes = 0;
  private failFrom: number | null = null;
  private failedIds = new Set<string>();

  constructor(readonly rootId = "root") {
    this.nodes.set(this.rootId, { id: this.rootId, kind: "folder", title: "AstralSync", url: "", parent: null, children: [] });
  }

  /** Every write from the n-th onwards throws, as when the browser is busy or closing. */
  failWritesFrom(n: number | null): void {
    this.failFrom = n === null ? null : this.writes + n;
  }

  /** Writes touching this item always throw. */
  failFor(id: string): void {
    this.failedIds.add(id);
  }

  private tick(id?: string): void {
    this.writes += 1;
    if (this.failFrom !== null && this.writes >= this.failFrom) throw new Error("browser write failed");
    if (id !== undefined && this.failedIds.has(id)) throw new Error("browser write failed");
  }

  private node(id: string): Node {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`no node ${id}`);
    return node;
  }

  // ---- the LocalTree the engine uses ----

  async read(): Promise<LocalNode> {
    const build = (id: string): LocalNode => {
      const node = this.node(id);
      return {
        id: node.id,
        kind: node.kind,
        title: node.title,
        url: node.kind === "bookmark" ? node.url : undefined,
        children: node.kind === "folder" ? node.children.map(build) : undefined,
      };
    };
    return build(this.rootId);
  }

  async children(id: string): Promise<string[]> {
    return [...this.node(id).children];
  }

  async createFolder(parentId: string, title: string): Promise<string> {
    this.tick(parentId);
    return this.insert("folder", parentId, title, "");
  }

  async createBookmark(parentId: string, title: string, url: string): Promise<string> {
    this.tick(parentId);
    return this.insert("bookmark", parentId, title, url);
  }

  async update(id: string, changes: { title?: string; url?: string }): Promise<void> {
    this.tick(id);
    const node = this.node(id);
    if (changes.title !== undefined) node.title = changes.title;
    if (changes.url !== undefined) node.url = changes.url;
  }

  async move(id: string, parentId: string, index: number): Promise<void> {
    this.tick(id);
    this.moveNow(id, parentId, index);
  }

  async remove(id: string): Promise<void> {
    this.tick(id);
    this.removeNow(id);
  }

  // ---- the user ----

  addFolder(title: string, parent: string = this.rootId): string {
    return this.insert("folder", parent, title, "");
  }

  addBookmark(title: string, url: string, parent: string = this.rootId): string {
    return this.insert("bookmark", parent, title, url);
  }

  rename(id: string, title: string): void {
    this.node(id).title = title;
  }

  setUrl(id: string, url: string): void {
    this.node(id).url = url;
  }

  moveTo(id: string, parent: string, index?: number): void {
    this.moveNow(id, parent, index ?? this.node(parent).children.length);
  }

  delete(id: string): void {
    // Like the browser: deleting a folder removes everything inside it.
    const node = this.node(id);
    for (const child of [...node.children]) this.delete(child);
    this.removeNow(id);
  }

  has(id: string): boolean {
    return this.nodes.has(id);
  }

  find(title: string): string {
    for (const node of this.nodes.values()) if (node.title === title && node.id !== this.rootId) return node.id;
    throw new Error(`no item titled ${title}`);
  }

  findBookmark(url: string): string {
    for (const node of this.nodes.values()) if (node.kind === "bookmark" && node.url === url) return node.id;
    throw new Error(`no bookmark ${url}`);
  }

  all(): Node[] {
    return [...this.nodes.values()].filter((node) => node.id !== this.rootId);
  }

  /** The tree as a comparable string, ignoring IDs. */
  shape(id: string = this.rootId): string {
    return this.node(id)
      .children.map((childId) => {
        const child = this.node(childId);
        return child.kind === "folder" ? `${child.title}{${this.shape(childId)}}` : `${child.title}|${child.url}`;
      })
      .join(",");
  }

  private insert(kind: Kind, parent: string, title: string, url: string): string {
    const id = `l${++this.next}`;
    this.nodes.set(id, { id, kind, title, url, parent, children: [] });
    this.node(parent).children.push(id);
    return id;
  }

  private moveNow(id: string, parentId: string, index: number): void {
    const node = this.node(id);
    const target = this.node(parentId);
    for (let cur: Node | undefined = target; cur; cur = cur.parent === null ? undefined : this.nodes.get(cur.parent)) {
      if (cur.id === id) throw new Error("cannot move a folder into itself");
    }
    const old = this.node(node.parent!);
    old.children.splice(old.children.indexOf(id), 1);
    target.children.splice(Math.min(index, target.children.length), 0, id);
    node.parent = parentId;
  }

  private removeNow(id: string): void {
    const node = this.node(id);
    if (node.children.length > 0) throw new Error("folder is not empty");
    const parent = this.node(node.parent!);
    parent.children.splice(parent.children.indexOf(id), 1);
    this.nodes.delete(id);
  }
}
