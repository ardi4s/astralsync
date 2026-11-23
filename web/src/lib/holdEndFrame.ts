/**
 * Holds an element at rest (identity transform, full opacity) with a finished
 * Web Animation, as a CSS animation with `fill-mode: both` did after it ended.
 *
 * Why: the old CSS entrances (popover, count) kept their element on its own
 * compositor layer for as long as it was shown, and Chrome antialiases text on
 * such a layer in greyscale. `motion` cancels its animation when it finishes,
 * which drops the layer and changes how the text is drawn. Holding the end
 * frame keeps the at-rest rendering identical. `from` is the entrance's first
 * frame; the hold lasts 1 ms and ends where the element already is.
 */
export function holdEndFrame(element: Element | null, from: Keyframe = { transform: "translate(0px, 0px)" }) {
  if (!element || !element.isConnected || typeof element.animate !== "function") return;
  element.animate([from, { transform: "translate(0px, 0px)", opacity: 1 }], { duration: 1, fill: "forwards" });
}
