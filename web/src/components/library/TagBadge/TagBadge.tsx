import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { tagHue } from "../../../lib/tagColor";
import { tagBadge, tagTone } from "./TagBadge.styles";

/** One tag, in its own colour. */
export function TagBadge({ name, children, className }: { name: string; children?: ReactNode; className?: string }) {
  const hue = tagHue(name);
  return (
    <span className={cn(tagBadge(), tagTone({ hue }), className)} data-tag-hue={hue}>
      {children ?? name}
    </span>
  );
}
