import { useRef, type ReactNode, type Ref } from "react";
import { formatRelativeTime, hostname } from "../../../lib/format";
import { morphName } from "../../../lib/layoutMorph";
import { useListMotion } from "../../../lib/listMotion";
import type { Bookmark } from "../../../lib/types";
import { Badge } from "../../ui/Badge";
import { FolderDot } from "../FolderDot";
import { Favicon } from "../Favicon";
import { SelectCheckbox } from "../SelectBox";
import { TagList } from "../TagList";
import {
  actions,
  caption,
  description,
  morphBox,
  row,
  saved,
  table,
  tableWrap,
  td,
  th,
  title,
  titleCell,
  titleText,
  url,
} from "./BookmarkTable.styles";

type Props = {
  bookmarks: Bookmark[];
  caption: string;
  selectMode: boolean;
  selected: ReadonlySet<string>;
  allSelected: boolean;
  selectAllRef: Ref<HTMLInputElement>;
  onToggleAll: () => void;
  onToggle: (id: string) => void;
  /** The "⋯" menu of one row. */
  renderMenu: (bookmark: Bookmark) => ReactNode;
};

export function BookmarkTable({
  bookmarks,
  caption: captionText,
  selectMode,
  selected,
  allSelected,
  selectAllRef,
  onToggleAll,
  onToggle,
  renderMenu,
}: Props) {
  // A column of dashes says nothing: show Tags only when something in this list has a tag.
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  useListMotion(
    bodyRef,
    bookmarks.map((bookmark) => bookmark.id),
  );
  const showTags = bookmarks.some((bookmark) => bookmark.tags.length > 0);
  return (
    <div className={tableWrap()}>
      <table className={table()}>
        <caption className={`${caption()} visually-hidden`}>
          {captionText}
        </caption>
        <thead>
          <tr>
            {selectMode && (
              <th scope="col" className={th({ column: "select" })}>
                <SelectCheckbox
                  ref={selectAllRef}
                  data-vt="bmx-all"
                  data-vt-class="bm-check"
                  checked={allSelected}
                  onChange={onToggleAll}
                  aria-label="Select all bookmarks"
                />
              </th>
            )}
            <th scope="col" className={th()}>
              <span data-vt="bmh-title" data-vt-class="bm-text">
                Bookmark
              </span>
            </th>
            <th scope="col" className={th({ column: "folder" })}>
              <span data-vt="bmh-folder" data-vt-class="bm-text">
                Folder
              </span>
            </th>
            {showTags && (
              <th scope="col" className={th({ column: "tags" })}>
                <span data-vt="bmh-tags" data-vt-class="bm-text">
                  Tags
                </span>
              </th>
            )}
            <th scope="col" className={th({ column: "saved" })}>
              <span data-vt="bmh-saved" data-vt-class="bm-text">
                Saved
              </span>
            </th>
            <th scope="col" className={th({ column: "actions" })}>
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {bookmarks.map((bookmark) => (
            <tr
              key={bookmark.id}
              className={row()}
              data-appear=""
              data-flip={bookmark.id}
              data-selected={selected.has(bookmark.id) ? "true" : undefined}
              data-vt={morphName("bm", bookmark.id)}
            >
              {selectMode && (
                <td className={td()}>
                  <SelectCheckbox
                    data-vt={morphName("bmx", bookmark.id)}
                    data-vt-class="bm-check"
                    checked={selected.has(bookmark.id)}
                    onChange={() => onToggle(bookmark.id)}
                    aria-label={`Select ${bookmark.title}`}
                  />
                </td>
              )}
              <td className={td()}>
                <div className={titleCell()}>
                  <Favicon
                    site={bookmark.url}
                    url={bookmark.faviconUrl}
                    size={16}
                    vt={morphName("bmi", bookmark.id)}
                  />
                  <div className={titleText()}>
                    <a
                      data-vt={morphName("bmt", bookmark.id)}
                      data-vt-class="bm-text"
                      className={title()}
                      href={bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {bookmark.title}
                    </a>
                    {bookmark.description && (
                      <p
                        className={description()}
                        data-vt={morphName("bmd", bookmark.id)}
                        data-vt-class="bm-text"
                      >
                        {bookmark.description}
                      </p>
                    )}
                    <span
                      className={url()}
                      data-vt={morphName("bmu", bookmark.id)}
                      data-vt-class="bm-text"
                    >
                      {hostname(bookmark.url)}
                    </span>
                  </div>
                </div>
              </td>
              <td className={td()}>
                <span
                  className={morphBox()}
                  data-vt={morphName("bmf", bookmark.id)}
                  data-vt-class="bm-text"
                >
                  <Badge variant="neutral">
                    <FolderDot stash={bookmark.folderName === "Stash"} />
                    {bookmark.folderName}
                  </Badge>
                </span>
              </td>
              {showTags && (
                <td className={td()}>
                  <TagList
                    tags={bookmark.tags}
                    limit={3}
                    vt={morphName("bmg", bookmark.id)}
                  />
                </td>
              )}
              <td className={td({ saved: true })}>
                <time
                  className={saved()}
                  dateTime={bookmark.createdAt}
                  data-vt={morphName("bmw", bookmark.id)}
                  data-vt-class="bm-text"
                >
                  {formatRelativeTime(bookmark.createdAt)}
                </time>
              </td>
              <td className={td()}>
                <div className={actions()}>{renderMenu(bookmark)}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
