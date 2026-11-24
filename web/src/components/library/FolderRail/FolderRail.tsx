import { Folder } from "lucide-react";
import { PressButton } from "../../ui/Pressable";
import { folderCount, folderIcon, folderLink, folderName, folderRail, folderRailTitle } from "./FolderRail.styles";

type RailFolder = { id: string; name: string; count: number };

/** Folder chips for the phone layout: one scrolling row, the current folder filled. */
export function FolderRail({
  folders,
  folderId,
  total,
  onSelect,
}: {
  folders: RailFolder[];
  folderId: string;
  /** Count shown on "All bookmarks"; omitted while loading. */
  total: number | undefined;
  onSelect: (id: string) => void;
}) {
  return (
    <nav className={folderRail()} aria-label="Folders">
      <p className={folderRailTitle()}>Folders</p>
      <PressButton
        className={folderLink()}
        aria-current={!folderId ? "true" : undefined}
        onClick={() => onSelect("")}
      >
        <span className={folderName()}>All bookmarks</span>
        <span className={folderCount()}>{total ?? ""}</span>
      </PressButton>
      {folders.map((folder) => (
        <PressButton
          key={folder.id}
          className={folderLink()}
          aria-current={folderId === folder.id ? "true" : undefined}
          onClick={() => onSelect(folder.id)}
        >
          <span className={folderName()}>
            <Folder size={14} aria-hidden="true" className={folderIcon()} />
            {folder.name}
          </span>
          <span className={folderCount()}>{folder.count}</span>
        </PressButton>
      ))}
    </nav>
  );
}
