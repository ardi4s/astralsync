import { CircleAlert, Laptop, Trash2 } from "lucide-react";
import { useState } from "react";
import { deviceSyncSummary, formatRelativeTime } from "../../../lib/format";
import type { Device } from "../../../lib/types";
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
import { ReviewDialog } from "../ReviewDialog";
import { deviceInsetRow, deviceItem, deviceStatus } from "./DeviceInsetRow.styles";

function deviceSubtitle(device: Device) {
  const meta = [device.browser, device.platform].filter(Boolean).join(" · ");
  const seen = device.online ? "Online now" : `Last seen ${formatRelativeTime(device.lastSeenAt)}`;
  const line = meta ? `${meta} · ${seen}` : seen;
  const sync = deviceSyncSummary(device.sync);
  return sync ? `${line} · ${sync}` : line;
}

export function DeviceInsetRow({ device, onRevoke }: { device: Device; onRevoke: () => void }) {
  const [reviewing, setReviewing] = useState(false);
  return (
    <InsetListRow className={deviceInsetRow()}>
      <SwipeRow
        enabled
        grouped
        leftColor="red"
        rightEnabled={false}
        leftLabel="Revoke"
        onSwipeRight={() => undefined}
        onSwipeLeft={onRevoke}
      >
        <div className={deviceItem()}>
          <div className={insetMain()}>
            <span className={insetLeading()}>
              <Laptop size={18} aria-hidden="true" />
            </span>
            <span className={insetText()}>
              <span className={insetTitle()}>{device.name}</span>
              <span className={insetSubtitle()}>{deviceSubtitle(device)}</span>
            </span>
            <span className={deviceStatus()} data-online={device.online ? "true" : undefined}>
              {device.online ? "Online" : "Offline"}
            </span>
          </div>
          <div className={insetAccessory()}>
            <ActionMenu
              label={`Actions for ${device.name}`}
              title={device.name}
              items={[
                ...(device.sync?.needsReview
                  ? [
                      {
                        id: "review",
                        label: "Needs review: what to do",
                        icon: <CircleAlert size={16} aria-hidden="true" />,
                        onSelect: () => setReviewing(true),
                      },
                    ]
                  : []),
                {
                  id: "revoke",
                  label: "Revoke",
                  icon: <Trash2 size={16} aria-hidden="true" />,
                  danger: true,
                  onSelect: onRevoke,
                },
              ]}
            />
          </div>
        </div>
      </SwipeRow>
      <ReviewDialog open={reviewing} deviceName={device.name} onClose={() => setReviewing(false)} />
    </InsetListRow>
  );
}
