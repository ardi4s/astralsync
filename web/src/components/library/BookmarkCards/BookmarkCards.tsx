import { useRef, type MouseEvent, type ReactNode } from "react";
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
import { TagList } from "../TagList";
import { actions, body, card, cards, description, domain, footer, header, title } from "./BookmarkCards.styles";

type Props = {
  bookmarks: Bookmark[];
  /** The phone shell (≤960px): glass cards, a cover area on every card. */
  mobile: boolean;
  selectMode: boolean;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onTap: (event: MouseEvent<HTMLElement>, id: string) => void;
  renderMenu: (bookmark: Bookmark) => ReactNode;
};

export function BookmarkCards({ bookmarks, mobile, selectMode, selected, onToggle, onTap, renderMenu }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useListMotion(
    ref,
    bookmarks.map((bookmark) => bookmark.id),
  );
  return (
    <div ref={ref} className={cards()}>
      {bookmarks.map((bookmark) => (
        <PressArticle
          key={bookmark.id}
          className={card()}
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
              shape="card"
              vt={morphName("bmc", bookmark.id)}
              siteName={bookmark.siteName}
            />
            <div className={body()}>
              <div className={header()}>
                <Favicon url={bookmark.faviconUrl} size={14} site={bookmark.url} vt={morphName("bmi", bookmark.id)} />
                <span className={domain()} data-vt={morphName("bmu", bookmark.id)} data-vt-class="bm-text">
                  {hostname(bookmark.url)}
                </span>
              </div>
              <TitleLink
                vt={morphName("bmt", bookmark.id)}
                className={title()}
                url={bookmark.url}
                detailTo={mobile ? `/bookmarks/${encodeURIComponent(bookmark.id)}` : undefined}
              >
                {bookmark.title}
              </TitleLink>
              {bookmark.description && (
                <p className={description()} data-vt={morphName("bmd", bookmark.id)} data-vt-class="bm-text">
                  {bookmark.description}
                </p>
              )}
              <div className={footer()}>
                <TagList tags={bookmark.tags} limit={2} vt={morphName("bmg", bookmark.id)} />
              </div>
            </div>
            <div className={actions()}>{renderMenu(bookmark)}</div>
          </CardSurface>
        </PressArticle>
      ))}
    </div>
  );
}
