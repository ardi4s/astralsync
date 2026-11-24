import { ArrowDown, Loader2 } from "lucide-react";
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { PULL_THRESHOLD, pullDistance, shouldRefresh } from "../../../lib/gestures";
import { badge, ptr } from "./PullToRefresh.styles";
import { DURATIONS, EASE_STANDARD } from "../../../lib/motion";

type PullToRefreshProps = {
  enabled: boolean;
  onRefresh: () => Promise<unknown>;
};

const HOLD = 56;
const MIN_SPIN_MS = 600;
// Fields, dialogs and menus keep their own touch behaviour.
const IGNORED = 'input, textarea, select, [role="dialog"], [role="menu"]';

/** Indicator opacity for a pull distance: fades in over the first 40 px. */
export function pullOpacity(distance: number): number {
  return Math.max(0, Math.min(1, distance / 40));
}

/** Same transform string as before, so the hidden indicator at rest is unchanged. */
const translateY = ({ y }: { y?: string | number }) => `translateY(${typeof y === "number" ? `${y}px` : (y ?? "0px")})`;

/**
 * Pull down from the top of the page to refetch what is on screen. It replaces
 * the browser's own pull-to-reload, which would throw away the app state.
 *
 * The indicator follows the finger through a motion value (no React render per
 * move); release, hold and return ease over 200 ms. Reduced motion jumps.
 */
export function PullToRefresh({ enabled, onRefresh }: PullToRefreshProps) {
  const y = useMotionValue(0);
  const opacity = useTransform(y, pullOpacity);
  const [active, setActive] = useState(false);
  const [armed, setArmed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const arrow = useRef<SVGSVGElement>(null);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useMotionValueEvent(y, "change", (value) => {
    const nextActive = value > 0;
    const nextArmed = value >= PULL_THRESHOLD;
    setActive((current) => (current === nextActive ? current : nextActive));
    setArmed((current) => (current === nextArmed ? current : nextArmed));
  });

  // The arrow turns to point up once a release would refresh.
  const turned = useRef(false);
  useEffect(() => {
    if (turned.current === armed || !arrow.current) return;
    turned.current = armed;
    const rotate = armed ? 180 : 0;
    if (reduced) arrow.current.style.transform = armed ? "rotate(180deg)" : "";
    else animate(arrow.current, { rotate }, { duration: DURATIONS.state, ease: EASE_STANDARD });
  }, [armed, reduced]);

  useEffect(() => {
    if (!enabled) return;

    const root = document.documentElement;
    const previous = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = "contain";

    let startY: number | null = null;
    let startX = 0;
    let pulling = false;
    let current = 0;

    /** Eases the indicator to `target` (reduced motion: jumps there). */
    const moveTo = (target: number) => {
      if (reducedRef.current) y.jump(target);
      else animate(y, target, { duration: DURATIONS.popover, ease: EASE_STANDARD });
    };

    const cancel = () => {
      startY = null;
      pulling = false;
      current = 0;
      moveTo(0);
    };

    const onStart = (event: TouchEvent) => {
      if (refreshingRef.current || event.touches.length !== 1) return;
      if (window.scrollY > 0 || document.body.style.overflow === "hidden") return;
      if ((event.target as Element | null)?.closest(IGNORED)) return;
      startY = event.touches[0].clientY;
      startX = event.touches[0].clientX;
    };

    const onMove = (event: TouchEvent) => {
      if (startY === null) return;
      const dy = event.touches[0].clientY - startY;
      const dx = event.touches[0].clientX - startX;
      if (!pulling && (dy <= 0 || Math.abs(dx) > Math.abs(dy))) {
        if (dy < 0) startY = null;
        return;
      }
      if (window.scrollY > 0) {
        cancel();
        return;
      }
      pulling = true;
      current = pullDistance(dy);
      y.stop();
      y.set(current);
    };

    const onEnd = async () => {
      const release = current;
      const wasPulling = pulling;
      startY = null;
      pulling = false;
      current = 0;
      if (!wasPulling) return;
      if (!shouldRefresh(release)) {
        moveTo(0);
        return;
      }
      refreshingRef.current = true;
      setRefreshing(true);
      moveTo(HOLD);
      try {
        await Promise.all([
          onRefreshRef.current(),
          new Promise((resolve) => setTimeout(resolve, MIN_SPIN_MS)),
        ]);
      } catch {
        // Each page shows its own error state.
      } finally {
        refreshingRef.current = false;
        setRefreshing(false);
        moveTo(0);
      }
    };

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", cancel);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", cancel);
      root.style.overscrollBehaviorY = previous;
    };
  }, [enabled, y]);

  if (!enabled) return null;

  return (
    <motion.div
      className={ptr()}
      data-active={active ? "true" : undefined}
      data-armed={armed ? "true" : undefined}
      data-refreshing={refreshing ? "true" : undefined}
      style={{ y, opacity }}
      transformTemplate={translateY}
      role="status"
    >
      <span className={badge()} aria-hidden="true">
        {refreshing ? <Loader2 className="animate-spin motion-reduce:animate-none" size={18} /> : <ArrowDown ref={arrow} size={18} />}
      </span>
      <span className="as-visually-hidden">{refreshing ? "Refreshing" : ""}</span>
    </motion.div>
  );
}
