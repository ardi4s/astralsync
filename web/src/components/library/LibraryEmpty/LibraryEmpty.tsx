import { Bookmark, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, button } from "../../ui/Button";
import {
  emptyActions,
  emptyBody,
  emptyDescription,
  emptyIcon,
  emptyPanel,
  emptyTitle,
} from "../../ui/StateViews/StateViews.styles";

/** No bookmarks: either nothing saved yet, or the filters match nothing. */
export function LibraryEmpty({ filtered, onAdd }: { filtered: boolean; onAdd: () => void }) {
  return (
    <div className={emptyPanel()}>
      <div className={emptyBody()}>
        <span className={emptyIcon()} aria-hidden="true">
          <Bookmark size={18} />
        </span>
        <h2 className={emptyTitle()}>{filtered ? "No matching bookmarks" : "No bookmarks yet"}</h2>
        <p className={emptyDescription()}>
          {filtered
            ? "No bookmark matches the current search, folder or filters. Clear them to see everything."
            : "Add a link here, share a page from Android, or pair a browser to sync its bookmarks. New links go to Stash."}
        </p>
        <div className={emptyActions()}>
          <Button variant="primary" onClick={onAdd}>
            <Plus size={16} aria-hidden="true" />
            Add bookmark
          </Button>
          {filtered && (
            <Link className={button({ variant: "secondary" })} to="/bookmarks">
              Clear filters
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
