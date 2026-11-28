import { Globe } from "lucide-react";
import { useState } from "react";
import { favicon, globe } from "./Favicon.styles";

/** `vt` is the layout-morph name, so the icon glides between layouts. */
export function Favicon({ url, size = 16, vt }: { url: string; size?: number; vt?: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <span
        className={favicon({ placeholder: true })}
        style={{ width: size, height: size }}
        aria-hidden="true"
        data-vt={vt}
      >
        <Globe size={size} strokeWidth={1.75} className={globe} />
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      className={favicon()}
      style={{ width: size, height: size }}
      data-vt={vt}
      onError={() => setFailed(true)}
    />
  );
}
