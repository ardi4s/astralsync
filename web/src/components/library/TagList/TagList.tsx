import type { ReactNode } from "react";
import type { BookmarkTag } from "../../../lib/types";
import { Badge } from "../../ui/Badge";
import { tagList } from "./TagList.styles";

/** The first few tags of a bookmark. `vt` is the layout-morph name. */
export function TagList({
  tags,
  limit,
  vt,
  fallback,
}: {
  tags: BookmarkTag[];
  limit: number;
  vt: string;
  /** Shown inside the list when the bookmark has no tags. */
  fallback?: ReactNode;
}) {
  return (
    <span className={tagList()} data-vt={vt} data-vt-class="bm-text">
      {tags.slice(0, limit).map((tag) => (
        <Badge key={`${tag.name}-${tag.source}`} variant="neutral">
          {tag.name}
        </Badge>
      ))}
      {tags.length ? null : fallback}
    </span>
  );
}
