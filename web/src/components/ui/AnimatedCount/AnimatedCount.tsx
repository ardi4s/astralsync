import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { animatedCount } from "./AnimatedCount.styles";

/**
 * A number (or short count text) that fades in and lifts 4px when it changes,
 * instead of snapping. The first render does not animate. Web only; reduced
 * motion shows the new value at once.
 *
 * Kept as a CSS keyframe on purpose (see tailwind-migration playbook): the held
 * animation keeps the count on its own compositor layer, which decides how the
 * text after it is antialiased on the desktop. Moving it to `motion` changes
 * that rendering across the content area.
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
