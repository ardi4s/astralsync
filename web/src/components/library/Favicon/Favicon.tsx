import { Globe } from "lucide-react";
import { useState } from "react";
import { hostname } from "../../../lib/format";
import { cn } from "../../../lib/cn";
import { tagHue } from "../../../lib/tagColor";
import { tagTone } from "../TagBadge";
import { favicon, globe } from "./Favicon.styles";

/** `site` is the saved page's address: a missing icon is then tinted from its host, so rows differ. `vt` is the layout-morph name, so the icon glides between layouts. */
export function Favicon({ url, size = 16, vt, site }: { url: string; size?: number; vt?: string; site?: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <span
        className={
          site
            ? cn(favicon({ placeholder: "tinted" }), tagTone({ hue: tagHue(hostname(site).replace(/^www\./, "")) }))
            : favicon({ placeholder: true })
        }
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
