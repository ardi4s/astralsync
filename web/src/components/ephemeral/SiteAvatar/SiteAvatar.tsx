import { Server } from "lucide-react";
import { useState } from "react";
import { hostInitial, hostname, isIpHost } from "../../../lib/format";
import { tagHue } from "../../../lib/tagColor";
import { tagTone } from "../../library/TagBadge";
import { cn } from "../../../lib/cn";
import { icon, letter } from "./SiteAvatar.styles";

/**
 * What sits in the grey disc of a history, tab or "From other browsers" row: the site's icon
 * when a bookmark on the same host has one cached by this server, else the host's first letter.
 * An icon that fails to load falls back to the letter.
 */
export function SiteAvatar({ url, icon: src }: { url: string; icon?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    const tone = tagTone({ hue: tagHue(hostname(url).replace(/^www\./, "")) });
    return (
      <span className={cn(letter(), tone)}>
        {isIpHost(url) ? <Server size={16} aria-hidden="true" /> : hostInitial(url)}
      </span>
    );
  }
  return <img src={src} alt="" className={icon()} onError={() => setFailed(true)} />;
}
