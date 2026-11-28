import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { hostInitial, hostname } from "../../../lib/format";
import type { Bookmark } from "../../../lib/types";
import { usePress } from "../../../lib/usePress";
import { CardSurface } from "../../library/CardSurface";
import { cover, empty, host, image, initial, item, rail, text, tile, title } from "./StashRail.styles";

function Cover({ bookmark }: { bookmark: Bookmark }): ReactNode {
  const [failed, setFailed] = useState(false);
  return (
    <span className={cover()}>
      {bookmark.coverUrl && !failed ? (
        <img className={image()} src={bookmark.coverUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <span className={initial()} aria-hidden="true">
          {hostInitial(bookmark.url)}
        </span>
      )}
    </span>
  );
}

function Tile({ bookmark }: { bookmark: Bookmark }): ReactNode {
  const press = usePress();
  return (
    <motion.a className={tile()} href={bookmark.url} target="_blank" rel="noreferrer" {...press}>
      <CardSurface>
        <Cover bookmark={bookmark} />
        <span className={text()}>
          <span className={title()}>{bookmark.title}</span>
          <span className={host()}>{hostname(bookmark.url)}</span>
        </span>
      </CardSurface>
    </motion.a>
  );
}

/** Newest saved links in the Stash. Empty is one quiet line, not a big panel. */
export function StashRail({ bookmarks }: { bookmarks: Bookmark[] }): ReactNode {
  if (bookmarks.length === 0) return <p className={empty()}>Nothing to sort. New saves land here.</p>;
  return (
    <ul className={rail()} aria-label="Stash">
      {bookmarks.map((bookmark) => (
        <li key={bookmark.id} className={item()} data-appear="">
          <Tile bookmark={bookmark} />
        </li>
      ))}
    </ul>
  );
}
