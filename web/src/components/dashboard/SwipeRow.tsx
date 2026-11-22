import { Pencil, Trash2 } from "lucide-react";
import { useRef, useState, type CSSProperties, type ReactNode, type TouchEvent } from "react";
import { haptic } from "../../lib/haptics";
import {
  SWIPE_COMMIT,
  classifyAxis,
  startsAtScreenEdge,
  swipeAction,
  swipeOffset,
  type Axis,
} from "../../lib/gestures";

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
  children: ReactNode;
};

type Touch = { x: number; y: number; axis: Axis; dx: number };

/**
 * Swipe right to edit, left to delete. Delete only opens the confirmation, it
 * never deletes on release. Every action is also in the row's "⋯" menu, so the
 * gesture is a shortcut and not the only way in.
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
  children,
}: SwipeRowProps) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const touch = useRef<Touch | null>(null);
  const swiped = useRef(false);
  const armed = useRef(false);

  if (!enabled) return <>{children}</>;

  function reset() {
    touch.current = null;
    armed.current = false;
    setDragging(false);
    setOffset(0);
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) return;
    const point = event.touches[0];
    if (startsAtScreenEdge(point.clientX, window.innerWidth)) return;
    touch.current = { x: point.clientX, y: point.clientY, axis: "pending", dx: 0 };
    swiped.current = false;
    armed.current = false;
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
      if (current.axis === "horizontal") setDragging(true);
    }
    if (current.axis !== "horizontal") return;

    if ((dx > 0 && !rightEnabled) || (dx < 0 && !leftEnabled)) {
      current.dx = 0;
      setOffset(0);
      return;
    }
    current.dx = dx;
    swiped.current = true;
    setOffset(swipeOffset(dx));

    const nowArmed = Math.abs(dx) >= SWIPE_COMMIT;
    if (nowArmed && !armed.current) haptic("light");
    armed.current = nowArmed;
  }

  function onTouchEnd() {
    const current = touch.current;
    const action = current?.axis === "horizontal" ? swipeAction(current.dx) : null;
    reset();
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

  const state = offset > 0 ? "edit" : offset < 0 ? "delete" : "idle";

  return (
    <div
      className="as-swipe"
      data-state={state}
      data-armed={armed.current ? "true" : undefined}
      style={{ "--as-swipe-progress": Math.min(1, Math.abs(offset) / SWIPE_COMMIT) } as CSSProperties}
    >
      <div className="as-swipe__bg as-swipe__bg--edit" aria-hidden="true">
        {rightIcon ?? <Pencil size={18} />}
        {rightLabel}
      </div>
      <div className="as-swipe__bg as-swipe__bg--delete" aria-hidden="true">
        {leftLabel}
        <Trash2 size={18} />
      </div>
      <div
        className="as-swipe__content"
        data-dragging={dragging ? "true" : undefined}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={reset}
        onClickCapture={onClickCapture}
      >
        {children}
      </div>
    </div>
  );
}
