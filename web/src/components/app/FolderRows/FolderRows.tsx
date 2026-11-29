import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { formatNumber } from "../../../lib/format";
import type { Folder } from "../../../lib/types";
import { PressPushLink } from "../../ui/Pressable";
import { FolderIcon } from "../FolderIcon";
import { badge, chevron, copy, count, name, note, row, rows } from "./FolderRows.styles";

/**
 * The folders directly inside `parentId` (`null` is the top level), in the saved order,
 * with the Stash first because it is the one that needs a look.
 */
export function childFolders(folders: Folder[], parentId: string | null): Folder[] {
  return folders
    .filter((folder) => folder.parentId === parentId)
    .sort((a, b) => Number(b.systemKind === "stash") - Number(a.systemKind === "stash") || a.position - b.position);
}

function describe(folder: Folder): string {
  if (folder.systemKind === "stash") return `${formatNumber(folder.count)} to sort`;
  return `${formatNumber(folder.count)} ${folder.count === 1 ? "item" : "items"}`;
}

export function FolderRows({
  folders,
  allCount,
}: {
  folders: Folder[];
  /** Adds an "All bookmarks" row at the end, linking to the flat list. */
  allCount?: number;
}): ReactNode {
  return (
    <ul className={rows()} aria-label="Folders">
      {folders.map((folder) => (
        <li key={folder.id} data-appear="">
          <PressPushLink className={row()} to={`/bookmarks?folder=${encodeURIComponent(folder.id)}`}>
            <FolderIcon kind={folder.systemKind === "stash" ? "stash" : "folder"} className="w-16" />
            <span className={copy()}>
              <span className={name()}>{folder.name}</span>
              {folder.systemKind === "stash" ? (
                <span className={note()}>Newest saves land here</span>
              ) : (
                <span className={count()}>{describe(folder)}</span>
              )}
            </span>
            {folder.systemKind === "stash" && folder.count > 0 ? (
              <span className={badge()} aria-label={describe(folder)}>
                {formatNumber(folder.count)}
              </span>
            ) : null}
            <ChevronRight size={20} aria-hidden="true" className={chevron()} />
          </PressPushLink>
        </li>
      ))}
      {allCount !== undefined ? (
        <li data-appear="">
          <PressPushLink className={row()} to="/bookmarks?all=1">
            <FolderIcon kind="bookmarks" className="w-16" />
            <span className={copy()}>
              <span className={name()}>All bookmarks</span>
              <span className={count()}>{formatNumber(allCount)} items</span>
            </span>
            <ChevronRight size={20} aria-hidden="true" className={chevron()} />
          </PressPushLink>
        </li>
      ) : null}
    </ul>
  );
}
