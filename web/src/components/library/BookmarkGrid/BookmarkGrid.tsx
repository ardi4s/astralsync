import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useListMotion } from "../../../lib/listMotion";
import { hostname } from "../../../lib/format";
import { morphName } from "../../../lib/layoutMorph";
import type { Bookmark } from "../../../lib/types";
import { PressArticle } from "../../ui/Pressable";
import { CardSurface } from "../CardSurface";
import { CoverLink } from "../CoverImage";
import { TitleLink } from "../TitleLink";
import { Favicon } from "../Favicon";
import { SelectBox } from "../SelectBox";
import { actions, body, domain, domainText, footer, grid, tile, title } from "./BookmarkGrid.styles";

type Props = {
  bookmarks: Bookmark[];
  /** Requested column count (2 to 8); tiles drop columns when they would get too narrow. */
  columns: number;
  /** The phone shell (≤960px): glass tiles, a cover area on every tile. */
  mobile: boolean;
  selectMode: boolean;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onTap: (event: MouseEvent<HTMLElement>, id: string) => void;
  renderMenu: (bookmark: Bookmark) => ReactNode;
};

export function BookmarkGrid({ bookmarks, columns, mobile, selectMode, selected, onToggle, onTap, renderMenu }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useListMotion(
    ref,
    bookmarks.map((bookmark) => bookmark.id),
  );
  return (
    <div ref={ref} className={grid()} style={{ "--as-grid-cols": columns } as CSSProperties} data-columns={columns}>
      {bookmarks.map((bookmark) => (
        <PressArticle
          key={bookmark.id}
          className={tile()}
          data-appear=""
          data-flip={bookmark.id}
          data-selected={selected.has(bookmark.id) ? "true" : undefined}
          data-select-mode={selectMode ? "true" : undefined}
          data-vt={morphName("bm", bookmark.id)}
          onClick={(event) => onTap(event, bookmark.id)}
        >
          <CardSurface>
            {selectMode && (
              <SelectBox
                kind="chip"
                checked={selected.has(bookmark.id)}
                title={bookmark.title}
                onChange={() => onToggle(bookmark.id)}
                vt={morphName("bmx", bookmark.id)}
              />
            )}
            <CoverLink
              url={bookmark.url}
              coverUrl={bookmark.coverUrl}
              title={bookmark.title}
              mobile={mobile}
              detailTo={mobile ? `/bookmarks/${encodeURIComponent(bookmark.id)}` : undefined}
              shape="tile"
              vt={morphName("bmc", bookmark.id)}
              siteName={bookmark.siteName}
            />
            <div className={body()}>
              <TitleLink
                vt={morphName("bmt", bookmark.id)}
                className={title()}
                url={bookmark.url}
                detailTo={mobile ? `/bookmarks/${encodeURIComponent(bookmark.id)}` : undefined}
              >
                {bookmark.title}
              </TitleLink>
              <div className={footer()}>
                <span className={domain()}>
                  <Favicon url={bookmark.faviconUrl} size={12} site={bookmark.url} vt={morphName("bmi", bookmark.id)} />
                  <span className={domainText()} data-vt={morphName("bmu", bookmark.id)} data-vt-class="bm-text">
                    {hostname(bookmark.url)}
                  </span>
                </span>
              </div>
            </div>
            <div className={actions()}>{renderMenu(bookmark)}</div>
          </CardSurface>
        </PressArticle>
      ))}
    </div>
  );
}
