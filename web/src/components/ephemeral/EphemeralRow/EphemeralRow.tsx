import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { hostInitial, hostname, normalizeHttpUrl } from "../../../lib/format";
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
import { activeDot, avatar, ephemeralMain, ephemeralRow, rowBox } from "./EphemeralRow.styles";

type Props = {
  url: string;
  /** Page title; the host is used when empty. */
  title: string;
  /** The subtitle: host, device and time. */
  subtitle: ReactNode;
  /** Shows a dot and "Active ·" before the host. */
  active?: boolean;
  onPromote: () => void;
  pending?: boolean;
  done?: boolean;
};

export function EphemeralRow({ url, title, subtitle, active, onPromote, pending, done }: Props) {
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
        rightLabel="Promote to Inbox"
        rightIcon={<Inbox size={18} />}
        onSwipeRight={onPromote}
        onSwipeLeft={() => undefined}
      >
        <div className={rowBox()} data-appear="">
          <a
            className={cn(insetMain(), ephemeralMain())}
            data-inset-main=""
            href={safeUrl}
            target="_blank"
            rel="noreferrer"
          >
            <span className={insetLeading()} aria-hidden="true">
              <span className={avatar()}>{hostInitial(url)}</span>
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
