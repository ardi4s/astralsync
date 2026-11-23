import { motion, useReducedMotion } from "motion/react";
import { cn } from "../../../lib/cn";
import { indicatorTarget, indicatorTransition, type IndicatorRect, type PillSpeed } from "../../../lib/useSlidingIndicator";
import { slidingPill } from "./SlidingPill.styles";

const px = (value: string | number | undefined) => (typeof value === "number" ? `${value}px` : (value ?? "0px"));

/** The same transform string the CSS version wrote, so the pill at rest is unchanged; none until placed. */
function translate3d({ x, y }: { x?: string | number; y?: string | number }) {
  if (x === undefined && y === undefined) return "none";
  return `translate3d(${px(x)}, ${px(y)}, 0)`;
}

/**
 * One background pill behind a group's items that slides to the active one
 * (measured by `useSlidingIndicator`). Moves with `motion`; reduced motion jumps.
 */
export function SlidingPill({
  rect,
  animate,
  speed = "web",
  className,
  ...data
}: {
  rect: IndicatorRect | null;
  animate: boolean;
  speed?: PillSpeed;
  className?: string;
} & { [key: `data-${string}`]: string | undefined }) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      {...data}
      aria-hidden="true"
      className={cn(slidingPill({ speed }), className)}
      initial={false}
      animate={indicatorTarget(rect, speed === "tabbar" && !animate)}
      transition={indicatorTransition(speed, animate, reduced)}
      transformTemplate={translate3d}
    />
  );
}
