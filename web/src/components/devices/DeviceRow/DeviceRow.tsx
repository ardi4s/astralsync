import { Laptop, Trash2 } from "lucide-react";
import { deviceSyncSummary, formatRelativeTime } from "../../../lib/format";
import type { Device } from "../../../lib/types";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { iconTile } from "../../ui/IconTile/IconTile.styles";
import {
  deviceActions,
  deviceMain,
  deviceMeta,
  deviceName,
  deviceRow,
  deviceText,
} from "./DeviceRow.styles";

export function DeviceRow({ device, onRevoke }: { device: Device; onRevoke: () => void }) {
  return (
    <div className={deviceRow()}>
      <div className={deviceMain()}>
        <span className={iconTile()} aria-hidden="true">
          <Laptop size={18} />
        </span>
        <div className={deviceText()}>
          <p className={deviceName()}>{device.name}</p>
          <p className={deviceMeta()}>
            {[device.browser, device.platform].filter(Boolean).join(" · ")} ·{" "}
            {device.online ? "Online now" : `Last seen ${formatRelativeTime(device.lastSeenAt)}`}
          </p>
          {device.sync ? (
            <p className={deviceMeta()} data-testid="device-sync">
              Bookmarks: {deviceSyncSummary(device.sync)}
            </p>
          ) : null}
        </div>
      </div>
      <div className={deviceActions()}>
        <Badge variant={device.online ? "success" : "neutral"}>{device.online ? "Online" : "Offline"}</Badge>
        <Button variant="tertiary" size="sm" onClick={onRevoke} aria-label={`Revoke ${device.name}`}>
          <Trash2 size={15} aria-hidden="true" />
          Revoke
        </Button>
      </div>
    </div>
  );
}
