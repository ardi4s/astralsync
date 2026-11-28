import { folderDot } from "./FolderDot.styles";

/** `Badge` spaces a child with `data-folder-dot` 6px from the label. */
export function FolderDot({ stash }: { stash: boolean }) {
  return <span className={folderDot()} data-folder-dot="" data-folder={stash ? "stash" : undefined} aria-hidden="true" />;
}
