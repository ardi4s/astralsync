import { useRef, type MouseEvent, type ReactNode } from "react";
import { formatRelativeTime, hostname } from "../../../lib/format";
import { morphName } from "../../../lib/layoutMorph";
import { useListMotion } from "../../../lib/listMotion";
import type { Bookmark } from "../../../lib/types";
import { SwipeRow } from "../../dashboard/SwipeRow";
import { Favicon } from "../Favicon";
import { SelectBox } from "../SelectBox";
import { TagList } from "../TagList";
import { TitleLink } from "../TitleLink";
import { actions, body, description, host, item, list, meta, time, title } from "./BookmarkList.styles";

type Props = {
  bookmarks: Bookmark[];
  selectMode: boolean;
  selected: ReadonlySet<string>;
  /** Rows swipe on a phone: right edits, left deletes. */
  swipeable: boolean;
  /** Phone: the title opens the Detail screen instead of the site. */
  detail?: boolean;
  onEdit: (bookmark: Bookmark) => void;
  onDelete: (bookmark: Bookmark) => void;
  onToggle: (id: string) => void;
  onTap: (event: MouseEvent<HTMLElement>, id: string) => void;
  renderMenu: (bookmark: Bookmark) => ReactNode;
};

export function BookmarkList({
  bookmarks,
  selectMode,
  selected,
  swipeable,
  detail = false,
  onEdit,
  onDelete,
  onToggle,
  onTap,
  renderMenu,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useListMotion(
    ref,
    bookmarks.map((bookmark) => bookmark.id),
  );
  return (
    <div className={list()} ref={ref}>
      {bookmarks.map((bookmark) => (
        <SwipeRow
          key={bookmark.id}
          enabled={swipeable && !selectMode}
          grouped
          onSwipeRight={() => onEdit(bookmark)}
          onSwipeLeft={() => onDelete(bookmark)}
        >
          <div
            className={item()}
            data-appear=""
            data-flip={bookmark.id}
            data-vt={morphName("bm", bookmark.id)}
            data-selected={selected.has(bookmark.id) ? "true" : undefined}
            data-select-mode={selectMode ? "true" : undefined}
            onClick={(event) => onTap(event, bookmark.id)}
          >
            {selectMode && (
              <SelectBox
                checked={selected.has(bookmark.id)}
                title={bookmark.title}
                onChange={() => onToggle(bookmark.id)}
                vt={morphName("bmx", bookmark.id)}
              />
            )}
            <Favicon url={bookmark.faviconUrl} size={18} site={bookmark.url} vt={morphName("bmi", bookmark.id)} />
            <div className={body()}>
              <TitleLink
                vt={morphName("bmt", bookmark.id)}
                className={title()}
                url={bookmark.url}
                detailTo={detail ? `/bookmarks/${encodeURIComponent(bookmark.id)}` : undefined}
              >
                {bookmark.title}
              </TitleLink>
              {bookmark.description && (
                <p className={description()} data-vt={morphName("bmd", bookmark.id)} data-vt-class="bm-text">
                  {bookmark.description}
                </p>
              )}
              <div className={meta()}>
                <span className={host()} data-vt={morphName("bmu", bookmark.id)} data-vt-class="bm-text">
                  {hostname(bookmark.url)}
                </span>
                <TagList tags={bookmark.tags} limit={3} vt={morphName("bmg", bookmark.id)} />
                <time
                  className={time()}
                  dateTime={bookmark.createdAt}
                  data-vt={morphName("bmw", bookmark.id)}
                  data-vt-class="bm-text"
                >
                  {formatRelativeTime(bookmark.createdAt)}
                </time>
              </div>
            </div>
            <div className={actions()}>{renderMenu(bookmark)}</div>
          </div>
        </SwipeRow>
      ))}
    </div>
  );
}
