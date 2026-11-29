import { Inbox as StashIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { hostname, normalizeHttpUrl } from "../../../lib/format";
import { statusDot } from "../../ui/StatusDot/StatusDot.styles";
import { SwipeRow } from "../../dashboard/SwipeRow";
import {
  InsetListRow,
  insetAccessory,
  insetLeading,
  insetMain,
  insetSubtitle,
  insetText,
  insetTitle,
} from "../../ui/InsetList";
import { PromoteButton } from "../PromoteButton";
import { SiteAvatar } from "../SiteAvatar";
import { activeDot, ephemeralMain, ephemeralRow, rowBox } from "./EphemeralRow.styles";

type Props = {
  url: string;
  /** Page title; the host is used when empty. */
  title: string;
  /** The subtitle: host, device and time. */
  subtitle: ReactNode;
  /** The site's icon, borrowed from a bookmark on the same host; the host's first letter when empty. */
  icon?: string;
  /** Shows a dot and "Active ·" before the host. */
  active?: boolean;
  onPromote: () => void;
  pending?: boolean;
  done?: boolean;
  /** The row's id: lets the list glide, add and remove it (lib/listMotion.ts). */
  flipId?: string;
};

export function EphemeralRow({ url, title, subtitle, icon, active, onPromote, pending, done, flipId }: Props) {
  const safeUrl = normalizeHttpUrl(url) ?? url;
  const host = hostname(url);
  const name = title || host;
  return (
    <InsetListRow className={ephemeralRow()}>
      <SwipeRow
        enabled
        grouped
        rightColor="green"
        leftEnabled={false}
        rightLabel="Keep in Stash"
        rightIcon={<StashIcon size={18} />}
        onSwipeRight={pending || done ? () => undefined : onPromote}
        onSwipeLeft={() => undefined}
      >
        <div className={rowBox()} data-appear="" data-flip={flipId}>
          <a
            className={cn(insetMain(), ephemeralMain())}
            data-inset-main=""
            href={safeUrl}
            target="_blank"
            rel="noreferrer"
          >
            <span className={insetLeading()} aria-hidden="true">
              <SiteAvatar url={url} icon={icon} />
            </span>
            <span className={insetText()}>
              <span className={insetTitle()}>{name}</span>
              <span className={insetSubtitle()}>
                {active ? (
                  <>
                    <span className={cn(statusDot({ online: true }), activeDot())} /> Active ·{" "}
                  </>
                ) : null}
                {subtitle}
              </span>
            </span>
          </a>
          <div className={insetAccessory()}>
            <PromoteButton shape="round" name={name} pending={pending} done={done} onPromote={onPromote} />
          </div>
        </div>
      </SwipeRow>
    </InsetListRow>
  );
}
