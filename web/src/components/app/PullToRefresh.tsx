import { ArrowDown, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PULL_THRESHOLD, pullDistance, shouldRefresh } from "../../lib/gestures";

type PullToRefreshProps = {
  enabled: boolean;
  onRefresh: () => Promise<unknown>;
};

const HOLD = 56;
const MIN_SPIN_MS = 600;
// Fields, dialogs and menus keep their own touch behaviour.
const IGNORED = 'input, textarea, select, [role="dialog"], [role="menu"]';

/**
 * Pull down from the top of the page to refetch what is on screen. It replaces
 * the browser's own pull-to-reload, which would throw away the app state.
 */
export function PullToRefresh({ enabled, onRefresh }: PullToRefreshProps) {
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;

    const root = document.documentElement;
    const previous = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = "contain";

    let startY: number | null = null;
    let startX = 0;
    let pulling = false;
    let current = 0;

    const cancel = () => {
      startY = null;
      pulling = false;
      current = 0;
      setDistance(0);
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
      setDistance(current);
    };

    const onEnd = async () => {
      const release = current;
      const wasPulling = pulling;
      startY = null;
      pulling = false;
      current = 0;
      if (!wasPulling) return;
      if (!shouldRefresh(release)) {
        setDistance(0);
        return;
      }
      refreshingRef.current = true;
      setRefreshing(true);
      setDistance(HOLD);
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
        setDistance(0);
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
  }, [enabled]);

  if (!enabled) return null;

  const armed = distance >= PULL_THRESHOLD;
  return (
    <div
      className="as-ptr"
      data-active={distance > 0 ? "true" : undefined}
      data-armed={armed ? "true" : undefined}
      data-refreshing={refreshing ? "true" : undefined}
      style={{ transform: `translateY(${distance}px)`, opacity: Math.min(1, distance / 40) }}
      role="status"
    >
      <span className="as-ptr__badge" aria-hidden="true">
        {refreshing ? <Loader2 className="animate-spin motion-reduce:animate-none" size={18} /> : <ArrowDown className="as-ptr__arrow" size={18} />}
      </span>
      <span className="as-visually-hidden">{refreshing ? "Refreshing" : ""}</span>
    </div>
  );
}
