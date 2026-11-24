import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../../../lib/useOnlineStatus";
import { offline } from "./OfflineBanner.styles";

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div className={offline()} role="status">
      <WifiOff size={14} aria-hidden="true" />
      You are offline. Saving and syncing resume when the connection returns.
    </div>
  );
}
