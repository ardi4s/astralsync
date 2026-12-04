import { Folder as FolderGlyph } from "lucide-react";
import type { ReactNode } from "react";
import { formatNumber } from "../../../lib/format";
import type { Folder } from "../../../lib/types";
import { PressPushLink } from "../../ui/Pressable";
import { FolderIcon } from "../FolderIcon";
import { count, glyph, name, phoneIcon, tile, tiles } from "./FolderTiles.styles";

/** Folders for the Home grid: top level, not the Stash (it has its own section), in the saved order. */
export function homeFolders(folders: Folder[], limit = 4): Folder[] {
  return folders
    .filter((folder) => folder.parentId === null && folder.systemKind !== "stash")
    .sort((a, b) => a.position - b.position)
    .slice(0, limit);
}

export function FolderTiles({ folders }: { folders: Folder[] }): ReactNode {
  return (
    <ul className={tiles()} aria-label="Folders">
      {folders.map((folder) => (
        <li key={folder.id} data-appear="">
          <PressPushLink className={tile()} to={`/bookmarks?folder=${encodeURIComponent(folder.id)}`}>
            <FolderIcon kind="folder" className={phoneIcon()} />
            <FolderGlyph className={glyph()} size={16} aria-hidden="true" />
            <span className={name()}>{folder.name}</span>
            <span className={count()}>
              {formatNumber(folder.count)} {folder.count === 1 ? "item" : "items"}
            </span>
          </PressPushLink>
        </li>
      ))}
    </ul>
  );
}
