import { folderDot } from "./FolderDot.styles";

/** `Badge` spaces a child with `data-folder-dot` 6px from the label. */
export function FolderDot({ inbox }: { inbox: boolean }) {
  return <span className={folderDot()} data-folder-dot="" data-folder={inbox ? "inbox" : undefined} aria-hidden="true" />;
}
