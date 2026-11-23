/** Share of the sheet height a drag must pass before releasing dismisses it. */
export const DISMISS_FRACTION = 0.3;
/** Release speed in px/ms that counts as a flick, whatever the distance. */
export const FLICK_VELOCITY = 0.5;
/** A flick must still travel this far, so a twitch does not close the sheet. */
export const MIN_FLICK_DISTANCE = 24;

export type DragSample = { t: number; y: number };

/** The sheet follows the finger down, never up. */
export function sheetOffset(dy: number): number {
  return dy > 0 ? dy : 0;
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
