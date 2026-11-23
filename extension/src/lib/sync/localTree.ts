import type { Kind } from "./forest";

/** A node of the browser's bookmark tree, as the engine sees it. */
export type LocalNode = {
  id: string;
  kind: Kind | "separator";
  title: string;
  url?: string;
  children?: LocalNode[];
};

/**
 * The browser's bookmarks under the sync root. Everything the engine reads or
 * writes goes through this interface, so the guard that keeps it inside the root
 * and the fakes used in tests have one place to plug in.
 */
export interface LocalTree {
  /** The folder that holds the synced bookmarks. */
  readonly rootId: string;
  /** The whole subtree under the root, root included. */
  read(): Promise<LocalNode>;
  /** Child IDs of a folder, in order. */
  children(id: string): Promise<string[]>;
  /** Creates at the end of the folder; order is fixed by `move` afterwards. */
  createFolder(parentId: string, title: string): Promise<string>;
  createBookmark(parentId: string, title: string, url: string): Promise<string>;
  update(id: string, changes: { title?: string; url?: string }): Promise<void>;
  /** `index` is where the item ends up among its new siblings. */
  move(id: string, parentId: string, index: number): Promise<void>;
  /** Removes one item. A folder must be empty. */
  remove(id: string, kind: Kind): Promise<void>;
}
