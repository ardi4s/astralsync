import { Bookmark } from "lucide-react";
import { useState } from "react";
import { PushLink } from "../../ui/PushLink";
import { cover, coverLink } from "./CoverImage.styles";

export function CoverImage({
  url,
  title,
  shape = "card",
  compact = false,
}: {
  url: string;
  title: string;
  shape?: "card" | "tile";
  /** Mobile: no cover means no empty cover area. */
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    if (compact) return null;
    return (
      <div className={cover({ shape, empty: true })} aria-hidden="true">
        <Bookmark size={20} />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={`Cover for ${title}`}
      className={cover({ shape })}
      onError={() => setFailed(true)}
    />
  );
}

/**
 * The cover as a link that keyboards and screen readers skip (the title is the
 * real link). On a phone a bookmark without a cover has no cover area at all.
 */
export function CoverLink({
  url,
  coverUrl,
  title,
  mobile,
  shape,
  vt,
  detailTo,
}: {
  /** Phone: open the Detail screen instead of the site. */
  detailTo?: string;
  url: string;
  coverUrl: string;
  title: string;
  mobile: boolean;
  shape: "card" | "tile";
  vt: string;
}) {
  if (mobile && !coverUrl) return null;
  if (detailTo) {
    return (
      <PushLink
        to={detailTo}
        direction="forward"
        className={coverLink()}
        data-vt={vt}
        data-vt-class="bm-cover"
        tabIndex={-1}
        aria-hidden="true"
      >
        <CoverImage url={coverUrl} title={title} shape={shape} compact={mobile} />
      </PushLink>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={coverLink()}
      data-vt={vt}
      data-vt-class="bm-cover"
      tabIndex={-1}
      aria-hidden="true"
    >
      <CoverImage url={coverUrl} title={title} shape={shape} compact={mobile} />
    </a>
  );
}
