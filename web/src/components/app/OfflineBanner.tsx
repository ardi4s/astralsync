import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../../lib/useOnlineStatus";

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div className="as-offline" role="status">
      <WifiOff size={14} aria-hidden="true" />
      You are offline. Saving and syncing resume when the connection returns.
    </div>
  );
}
