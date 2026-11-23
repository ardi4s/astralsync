import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { animatedCount } from "./AnimatedCount.styles";

/**
 * A number (or short count text) that cross-fades and lifts 4px when it changes,
 * instead of snapping. The first render does not animate. Desktop only in CSS;
 * reduced motion shows the new value at once.
 */
export function AnimatedCount({ value, className = "" }: { value: ReactNode; className?: string }) {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  return (
    <span
      key={String(value)}
      className={cn(animatedCount(), className)}
      data-animate={mounted.current ? "true" : undefined}
    >
      {value}
    </span>
  );
}
