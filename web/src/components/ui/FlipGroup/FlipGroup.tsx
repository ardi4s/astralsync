import { useRef, type ReactNode } from "react";
import { useListMotion } from "../../../lib/listMotion";

/**
 * Wraps several lists (History's days, Open tabs' browsers) so their rows glide, arrive and
 * leave together when `ids` change (lib/listMotion.ts). The wrapper is `display: contents`:
 * it adds no box, so the page's own spacing is untouched. Rows carry `data-flip`.
 */
export function FlipGroup({ ids, children }: { ids: readonly string[]; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useListMotion(ref, ids);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}
