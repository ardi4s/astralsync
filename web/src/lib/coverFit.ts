/**
 * Whether a cover should be shown whole (over a blurred copy) rather than cropped to fill its
 * box: when its shape differs from the box by more than 12%, filling would cut off a good part.
 * Sizes of zero (not laid out yet) never ask for it.
 */
export function coverNeedsFit(naturalWidth: number, naturalHeight: number, boxWidth: number, boxHeight: number): boolean {
  if (!(naturalWidth > 0 && naturalHeight > 0 && boxWidth > 0 && boxHeight > 0)) return false;
  return Math.abs(Math.log(naturalWidth / naturalHeight / (boxWidth / boxHeight))) > Math.log(1.12);
}
