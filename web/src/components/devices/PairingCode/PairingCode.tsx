import { formatDateTime } from "../../../lib/format";
import { pairingCode, pairingHelp, pairingKicker, pairingValue } from "./PairingCode.styles";

export function PairingCode({ code, expiresAt }: { code: string; expiresAt: string }) {
  return (
    <div className={pairingCode()}>
      <span className={pairingKicker()}>One-time code</span>
      <span className={pairingValue()}>{code}</span>
      <span className={pairingHelp()}>Expires {formatDateTime(expiresAt)}. Single use.</span>
    </div>
  );
}
