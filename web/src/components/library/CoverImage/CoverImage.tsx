import { Bookmark } from "lucide-react";
import { useState } from "react";
import { coverLabel } from "../../../lib/coverPlaceholder";
import { PushLink } from "../../ui/PushLink";
import { CoverPlaceholder } from "../CoverPlaceholder";
import { cover, coverLink } from "./CoverImage.styles";

export function CoverImage({
  url,
  title,
  shape = "card",
  mobile = false,
  siteName,
  pageUrl = "",
}: {
  url: string;
  title: string;
  shape?: "card" | "tile";
  /** Phone: no cover (or one that fails to load) shows the site name on a colour mesh. */
  mobile?: boolean;
  siteName?: string;
  pageUrl?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    if (mobile) return <CoverPlaceholder name={coverLabel(siteName, pageUrl)} shape={shape} />;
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
 * real link). A bookmark without a cover keeps its cover area: a quiet icon box on the
 * web, the site name on a colour mesh on a phone, so every card is the same size.
 */
export function CoverLink({
  url,
  coverUrl,
  title,
  mobile,
  shape,
  vt,
  detailTo,
  siteName,
}: {
  /** Phone: open the Detail screen instead of the site. */
  detailTo?: string;
  url: string;
  coverUrl: string;
  title: string;
  mobile: boolean;
  shape: "card" | "tile";
  vt: string;
  /** The server's short site name, drawn on the phone's placeholder. */
  siteName?: string;
}) {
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
        <CoverImage url={coverUrl} title={title} shape={shape} mobile={mobile} siteName={siteName} pageUrl={url} />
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
      <CoverImage url={coverUrl} title={title} shape={shape} mobile={mobile} siteName={siteName} pageUrl={url} />
    </a>
  );
}
