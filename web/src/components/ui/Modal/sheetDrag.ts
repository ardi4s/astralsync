/** Share of the sheet height a drag must pass before releasing dismisses it. */
export const DISMISS_FRACTION = 0.3;
/** Release speed in px/ms that counts as a flick, whatever the distance. */
export const FLICK_VELOCITY = 0.5;
/** A flick must still travel this far, so a twitch does not close the sheet. */
export const MIN_FLICK_DISTANCE = 24;

export type DragSample = { t: number; y: number };

/** How hard the sheet resists being pulled up past its resting place (iOS uses 0.55). */
export const RUBBER_BAND = 0.55;

/**
 * Distance covered when pulled `distance` px past an edge: starts 1:1-ish, then
 * resists more and more, never passing `dimension` (the UIScrollView curve).
 */
export function rubberBand(distance: number, dimension: number, constant = RUBBER_BAND): number {
  if (!(distance > 0) || !(dimension > 0)) return 0;
  return (1 - 1 / ((distance * constant) / dimension + 1)) * dimension;
}

/** The sheet follows the finger down 1:1; pulled up it gives a little and resists. */
export function sheetOffset(dy: number, sheetHeight = 0): number {
  if (dy >= 0) return dy;
  const give = rubberBand(-dy, sheetHeight);
  return give === 0 ? 0 : -give;
}

/** Downward speed in px/ms over the most recent samples (last 100ms). */
export function flickVelocity(samples: DragSample[]): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const recent = samples.filter((sample) => last.t - sample.t <= 100);
  const first = recent[0];
  const elapsed = last.t - first.t;
  if (elapsed <= 0) return 0;
  return (last.y - first.y) / elapsed;
}

export function shouldDismissSheet(offset: number, sheetHeight: number, velocity: number): boolean {
  if (offset <= 0) return false;
  if (sheetHeight > 0 && offset >= sheetHeight * DISMISS_FRACTION) return true;
  return velocity >= FLICK_VELOCITY && offset >= MIN_FLICK_DISTANCE;
}

export type SheetRelease = { action: "dismiss"; remaining: number } | { action: "back" };

/** What a released drag does: leave (with the distance still to cover) or spring back. */
export function sheetRelease(offset: number, sheetHeight: number, velocity: number, cancelled = false): SheetRelease {
  if (!cancelled && shouldDismissSheet(offset, sheetHeight, velocity)) {
    return { action: "dismiss", remaining: Math.max(0, sheetHeight - offset) };
  }
  return { action: "back" };
}
