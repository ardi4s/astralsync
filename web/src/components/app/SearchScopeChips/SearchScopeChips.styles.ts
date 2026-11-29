import { cva } from "class-variance-authority";

/**
 * "What do you want to search": a row of capsule chips under the search field. The
 * chosen one is yellow (the selected-filter colour) with its own ink; the others are
 * the grey field fill. A row that is too wide scrolls sideways instead of wrapping.
 *
 * The yellow is one `SlidingPill` (`chipPill`) that slides to the chosen chip; the chosen
 * chip itself turns transparent so the pill shows through, and its label colour follows.
 */
export const chips = cva([
  "relative m-0 flex list-none gap-2 overflow-x-auto p-0 no-scrollbar",
  "[margin-inline:calc(-1*var(--as-gutter-start))_calc(-1*var(--as-gutter-end))]",
  "[padding-inline:var(--as-gutter-start)_var(--as-gutter-end)]",
  // A row that hides chips fades the hidden side (data-fade-* from useOverflowEdges).
  "data-[fade-end=true]:[mask-image:linear-gradient(to_right,black_calc(100%_-_40px),transparent)]",
  "data-[fade-start=true]:[mask-image:linear-gradient(to_left,black_calc(100%_-_40px),transparent)]",
  "data-[fade-start=true]:data-[fade-end=true]:[mask-image:linear-gradient(to_right,transparent,black_40px,black_calc(100%_-_40px),transparent)]",
]);

export const chip = cva([
  "inline-flex h-9 flex-none cursor-pointer items-center rounded-full border-none bg-field px-4 text-[15px]/[20px] font-semibold text-text",
  "relative z-1 [-webkit-tap-highlight-color:transparent]",
  "[transition:background-color_160ms_var(--ease-out),color_var(--duration-slide)_var(--ease-spring-snappy)]",
  "aria-pressed:bg-transparent aria-pressed:text-on-attention",
  "focus-visible:shadow-focus focus-visible:outline-none motion-reduce:transition-none",
]);

/** The sliding yellow behind the chosen chip. */
export const chipPill = cva("rounded-full bg-attention");
