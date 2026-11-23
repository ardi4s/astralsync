/** Distance in px a pull must reach before releasing triggers a refresh. */
export const PULL_THRESHOLD = 72;
export const PULL_MAX = 120;
/** Distance in px a row must be dragged before releasing triggers its action. */
export const SWIPE_COMMIT = 96;
export const SWIPE_MAX = 140;
/** Movement below this is a tap or a tremor, not a gesture. */
export const GESTURE_SLOP = 10;
/** Swipes that start this close to a screen edge belong to the system's back gesture. */
export const EDGE_GUARD = 24;

export type Axis = "pending" | "horizontal" | "vertical";
export type SwipeAction = "edit" | "delete" | null;

/**
 * Decides whether a touch is a horizontal swipe or a scroll. Horizontal needs a
 * clear majority, so a slightly diagonal scroll never moves a row.
 */
export function classifyAxis(dx: number, dy: number): Axis {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (Math.max(x, y) < GESTURE_SLOP) return "pending";
  return x > y * 1.5 ? "horizontal" : "vertical";
}

/** How far the indicator travels for a finger movement of dy: it resists, then stops. */
export function pullDistance(dy: number): number {
  if (!(dy > 0)) return 0;
  return Math.min(PULL_MAX, dy * 0.6);
}

export function shouldRefresh(distance: number): boolean {
  return distance >= PULL_THRESHOLD;
}

/** Row offset for a finger movement of dx: 1:1 up to the commit point, then it stiffens. */
export function swipeOffset(dx: number): number {
  const distance = Math.abs(dx);
  if (distance <= SWIPE_COMMIT) return dx;
  const stretched = Math.min(SWIPE_MAX, SWIPE_COMMIT + (distance - SWIPE_COMMIT) * 0.35);
  return Math.sign(dx) * stretched;
}

/** Right edits, left deletes. Anything short of the commit distance does nothing. */
export function swipeAction(dx: number): SwipeAction {
  if (dx >= SWIPE_COMMIT) return "edit";
  if (dx <= -SWIPE_COMMIT) return "delete";
  return null;
}

export function startsAtScreenEdge(x: number, screenWidth: number): boolean {
  return x < EDGE_GUARD || x > screenWidth - EDGE_GUARD;
}

export type SwipeSample = { t: number; x: number };

/** Horizontal speed in px/ms over the most recent samples (last 100 ms). */
export function swipeVelocity(samples: SwipeSample[]): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const first = samples.find((sample) => last.t - sample.t <= 100) ?? last;
  const elapsed = last.t - first.t;
  if (elapsed <= 0) return 0;
  return (last.x - first.x) / elapsed;
}
