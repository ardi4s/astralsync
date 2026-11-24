import { Pencil, Trash2 } from "lucide-react";
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { haptic } from "../../../lib/haptics";
import {
  SWIPE_COMMIT,
  classifyAxis,
  startsAtScreenEdge,
  swipeAction,
  swipeOffset,
  swipeVelocity,
  type Axis,
  type SwipeSample,
} from "../../../lib/gestures";
import { PLAYED } from "../../../lib/motion";
import { swipe, swipeContent, swipeLayer } from "./SwipeRow.styles";

type SwipeRowProps = {
  /** Gestures are only wired up for touch layouts; elsewhere the row is plain. */
  enabled: boolean;
  onSwipeRight: () => void;
  onSwipeLeft: () => void;
  /** Label and icon shown behind a right swipe. Defaults to "Edit" with a pencil. */
  rightLabel?: string;
  rightIcon?: ReactNode;
  /** Label shown behind a left swipe. Defaults to "Delete". */
  leftLabel?: string;
  /** Set false when a direction has no action; the row then does not move that way. */
  rightEnabled?: boolean;
  leftEnabled?: boolean;
  /** The row sits inside a glass or inset group: transparent until a swipe opens. */
  grouped?: boolean;
  /** Colour of the layer behind a right swipe (default neutral). */
  rightColor?: "green";
  /** Colour of the layer behind a left swipe (default danger). */
  leftColor?: "red";
  children: ReactNode;
};

type Touch = { x: number; y: number; axis: Axis; dx: number; samples: SwipeSample[] };
type SwipeState = "idle" | "edit" | "delete";

const stateFor = (offset: number): SwipeState => (offset > 0 ? "edit" : offset < 0 ? "delete" : "idle");

/**
 * Swipe right to edit, left to delete. Delete only opens the confirmation, it
 * never deletes on release. Every action is also in the row's "⋯" menu, so the
 * gesture is a shortcut and not the only way in.
 *
 * The row follows the finger 1:1 through a motion value (no React render per
 * move) and springs back on release, carrying the finger's speed. The action
 * behind it fades in with the distance; its icon grows once the swipe is armed.
 */
export function SwipeRow({
  enabled,
  onSwipeRight,
  onSwipeLeft,
  rightLabel = "Edit",
  rightIcon,
  leftLabel = "Delete",
  rightEnabled = true,
  leftEnabled = true,
  grouped = false,
  rightColor,
  leftColor,
  children,
}: SwipeRowProps) {
  const x = useMotionValue(0);
  const editOpacity = useTransform(x, [0, SWIPE_COMMIT], [0, 1]);
  const deleteOpacity = useTransform(x, [-SWIPE_COMMIT, 0], [1, 0]);
  const [state, setState] = useState<SwipeState>("idle");
  const [armed, setArmed] = useState(false);
  const reduced = useReducedMotion();
  const touch = useRef<Touch | null>(null);
  const swiped = useRef(false);
  const editBg = useRef<HTMLDivElement>(null);
  const deleteBg = useRef<HTMLDivElement>(null);
  const iconArmed = useRef(false);

  useMotionValueEvent(x, "change", (value) => {
    const next = stateFor(value);
    setState((current) => (current === next ? current : next));
  });

  // The icon behind the row grows while the swipe is armed (snappy spring).
  useEffect(() => {
    if (iconArmed.current === armed) return;
    iconArmed.current = armed;
    if (reduced) return;
    for (const bg of [editBg.current, deleteBg.current]) {
      const icon = bg?.querySelector("svg");
      if (icon) animate(icon, { scale: armed ? 1.25 : 1 }, PLAYED.snappy380);
    }
  }, [armed, reduced]);

  if (!enabled) return <>{children}</>;

  function settle(velocity: number) {
    touch.current = null;
    setArmed(false);
    if (reduced) x.jump(0);
    else animate(x, 0, { ...PLAYED.smooth400, velocity });
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) return;
    const point = event.touches[0];
    if (startsAtScreenEdge(point.clientX, window.innerWidth)) return;
    x.stop();
    touch.current = {
      x: point.clientX - x.get(),
      y: point.clientY,
      axis: "pending",
      dx: 0,
      samples: [{ t: event.timeStamp, x: point.clientX }],
    };
    swiped.current = false;
  }

  function onTouchMove(event: TouchEvent<HTMLDivElement>) {
    const current = touch.current;
    if (!current) return;
    const point = event.touches[0];
    const dx = point.clientX - current.x;
    const dy = point.clientY - current.y;

    if (current.axis === "pending") {
      current.axis = classifyAxis(dx, dy);
      if (current.axis === "vertical") {
        touch.current = null;
        return;
      }
    }
    if (current.axis !== "horizontal") return;

    current.samples.push({ t: event.timeStamp, x: point.clientX });
    if (current.samples.length > 8) current.samples.shift();
    if ((dx > 0 && !rightEnabled) || (dx < 0 && !leftEnabled)) {
      current.dx = 0;
      x.set(0);
      return;
    }
    current.dx = dx;
    swiped.current = true;
    x.set(swipeOffset(dx));

    const nowArmed = Math.abs(dx) >= SWIPE_COMMIT;
    if (nowArmed && !armed) haptic("light");
    if (nowArmed !== armed) setArmed(nowArmed);
  }

  function onTouchEnd() {
    const current = touch.current;
    const action = current?.axis === "horizontal" ? swipeAction(current.dx) : null;
    settle(current ? swipeVelocity(current.samples) * 1000 : 0);
    if (action === "edit") onSwipeRight();
    if (action === "delete") onSwipeLeft();
  }

  // A swipe that ends on a link must not also follow it.
  function onClickCapture(event: React.MouseEvent) {
    if (swiped.current) {
      event.preventDefault();
      event.stopPropagation();
      swiped.current = false;
    }
  }

  return (
    <div className={swipe()} data-swipe-row="" data-state={state}>
      <motion.div
        ref={editBg}
        className={swipeLayer({ side: "edit", tone: rightColor ?? "neutral" })}
        aria-hidden="true"
        style={{ opacity: editOpacity }}
      >
        {rightIcon ?? <Pencil size={18} />}
        {rightLabel}
      </motion.div>
      <motion.div
        ref={deleteBg}
        className={swipeLayer({ side: "delete", tone: leftColor ?? "danger" })}
        aria-hidden="true"
        style={{ opacity: deleteOpacity }}
      >
        {leftLabel}
        <Trash2 size={18} />
      </motion.div>
      <motion.div
        className={swipeContent({ grouped })}
        style={{ x }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => settle(0)}
        onClickCapture={onClickCapture}
      >
        {children}
      </motion.div>
    </div>
  );
}
