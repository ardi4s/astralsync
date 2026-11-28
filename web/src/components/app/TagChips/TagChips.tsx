import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { tagHue } from "../../../lib/tagColor";
import type { TagCount } from "../../../lib/types";
import { tagTone } from "../../library/TagBadge";
import { PushLink } from "../../ui/PushLink";
import { chip, chips, count, hash } from "./TagChips.styles";

/** A row of tag capsules; each opens the bookmarks with that tag. Nothing renders without tags. */
export function TagChips({ tags }: { tags: TagCount[] }): ReactNode {
  if (tags.length === 0) return null;
  return (
    <ul className={chips()} aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag.name}>
          <PushLink
            to={`/bookmarks?tag=${encodeURIComponent(tag.name)}`}
            className={cn(chip(), tagTone({ hue: tagHue(tag.name) }))}
            data-tag-hue={tagHue(tag.name)}
            aria-label={`${tag.name}, ${tag.count} ${tag.count === 1 ? "bookmark" : "bookmarks"}`}
          >
            <span aria-hidden="true">
              <span className={hash()}>#</span>
              {tag.name}
            </span>
            <span className={count()} aria-hidden="true">
              {tag.count}
            </span>
          </PushLink>
        </li>
      ))}
    </ul>
  );
}
