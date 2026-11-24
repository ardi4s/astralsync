import { ExternalLink, Inbox, Link2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { hostname, normalizeHttpUrl } from "../../../lib/format";
import { statusDot } from "../../ui/StatusDot/StatusDot.styles";
import { SwipeRow } from "../../dashboard/SwipeRow";
import { ActionMenu } from "../../ui/ActionMenu";
import {
  InsetListRow,
  insetAccessory,
  insetLeading,
  insetMain,
  insetSubtitle,
  insetText,
  insetTitle,
} from "../../ui/InsetList";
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
  onCopy: (url: string) => void;
};

export function EphemeralRow({ url, title, subtitle, active, onPromote, onCopy }: Props) {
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
              <span className={avatar()}>{host.replace(/^www\./, "").charAt(0).toUpperCase()}</span>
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
            <ActionMenu
              label={`Actions for ${name}`}
              title={name}
              description={host}
              items={[
                {
                  id: "open",
                  label: "Open",
                  icon: <ExternalLink size={16} aria-hidden="true" />,
                  href: safeUrl,
                },
                {
                  id: "copy",
                  label: "Copy link",
                  icon: <Link2 size={16} aria-hidden="true" />,
                  onSelect: () => onCopy(safeUrl),
                },
                {
                  id: "promote",
                  label: "Promote to Inbox",
                  icon: <Inbox size={16} aria-hidden="true" />,
                  onSelect: onPromote,
                },
              ]}
            />
          </div>
        </div>
      </SwipeRow>
    </InsetListRow>
  );
}
