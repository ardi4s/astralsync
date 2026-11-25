import type { ReactNode } from "react";
import { PushLink } from "../../ui/PushLink";

/**
 * A bookmark's title link. On the web (and desktop) it opens the site in a new tab.
 * On the phone `detailTo` is set and it opens the Detail screen instead; the site
 * is one tap further, behind Open.
 */
export function TitleLink({
  url,
  detailTo,
  className,
  vt,
  children,
}: {
  url: string;
  detailTo?: string;
  className: string;
  vt: string;
  children: ReactNode;
}) {
  if (detailTo) {
    return (
      <PushLink to={detailTo} direction="forward" className={className} data-vt={vt} data-vt-class="bm-text">
        {children}
      </PushLink>
    );
  }
  return (
    <a className={className} href={url} target="_blank" rel="noreferrer" data-vt={vt} data-vt-class="bm-text">
      {children}
    </a>
  );
}
