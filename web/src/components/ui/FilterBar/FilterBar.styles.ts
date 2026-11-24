import { cva } from "class-variance-authority";

/**
 * FilterBar: chips on the left, controls and a count on the right.
 *
 * On the web a sliding pill (`SlidingPill`, moved by `motion`) paints the
 * selected chip, so the chips themselves are transparent outlines and the label
 * colour follows the pill. On the PWA the chips fill and the pill is hidden.
 *
 * Chips carry `data-chip`; the component finds them with that, not a class.
 */
export const filterBar = cva("flex min-w-0 items-center gap-3");

export const filterChips = cva([
  "no-scrollbar flex min-w-0 flex-[1_1_auto] gap-2 overflow-x-auto overscroll-x-contain",
  // Room for the focus ring inside the scroll box.
  "-m-[3px] p-[3px] web:relative",
  "data-[fade-end=true]:[mask-image:linear-gradient(to_right,black_calc(100%_-_40px),transparent)]",
  "data-[fade-start=true]:[mask-image:linear-gradient(to_left,black_calc(100%_-_40px),transparent)]",
  "data-[fade-start=true]:data-[fade-end=true]:[mask-image:linear-gradient(to_right,transparent,black_40px,black_calc(100%_-_40px),transparent)]",
]);

/** Colour of the `SlidingPill` behind the chips. */
export const filterPill = cva("web:rounded-full web:bg-primary");

export const filterChip = cva([
  "inline-flex h-(--control-height-sm) flex-[0_0_auto] cursor-pointer items-center gap-2 rounded-full border border-solid border-border",
  "bg-bg px-3 text-[13px]/[18px] whitespace-nowrap text-text-secondary",
  "not-aria-pressed:hover:border-border-strong not-aria-pressed:hover:text-text focus-visible:outline-none focus-visible:shadow-focus",
  "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary",
  "transition-[background-color,border-color,color] duration-(--duration-state) ease-standard motion-reduce:transition-none",
  "web:relative web:z-1 web:bg-transparent",
  "web:aria-pressed:border-transparent web:aria-pressed:bg-transparent",
  "web:[transition:color_var(--duration-slide)_var(--ease-spring-snappy),border-color_var(--duration-state)_var(--ease-standard)]",
  "web:motion-reduce:transition-none",
]);

export const filterCount = cva("text-[12px] tabular-nums opacity-70");

export const filterControls = cva("flex flex-none items-center gap-2");

export const filterMeta = cva("text-[12px]/[16px] whitespace-nowrap text-text-muted tabular-nums");

/** A labelled on/off switch in the controls slot ("Active only"). The switch itself is `as-switch` from the token package, shared with the extension. */
export const filterSwitch = cva(
  "inline-flex h-(--control-height-sm) cursor-pointer items-center gap-2 text-[13px] text-text-secondary select-none has-[:checked]:text-text",
);
