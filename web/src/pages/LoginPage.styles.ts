import { cva } from "class-variance-authority";

/**
 * Sign in. One quiet column, no card: the brand in the top corner, the form in the middle,
 * the version at the bottom. Web (≥961px) keeps flat Geist; the phone gets its own type
 * roles and capsule controls from the shared field and button styles.
 *
 * The host under the heading is the server you are signing in to (self-hosted: there can
 * be more than one), so it is Geist Mono, as hosts are everywhere else.
 */
export const screen = cva([
  "grid min-h-dvh grid-rows-[auto_1fr_auto] bg-bg text-text",
  "px-6 py-5 web:px-8 web:py-6",
  "pwa:pt-[max(var(--space-6),calc(env(safe-area-inset-top)+var(--space-3)))]",
  "pwa:pb-[max(var(--space-6),calc(env(safe-area-inset-bottom)+var(--space-3)))]",
]);

export const brand = cva("flex items-center gap-2 text-text no-underline");

export const brandName = cva("text-[15px]/[20px] font-semibold tracking-[-0.2px]");

/** Centred on the web; on the phone it sits in the upper third, where a thumb and the keyboard leave room. */
export const main = cva([
  "grid w-full justify-items-center",
  "web:place-items-center pwa:items-start pwa:pt-[12vh]",
]);

export const column = cva("grid w-[min(360px,100%)] gap-8");

export const header = cva("grid gap-2");

export const title = cva([
  "m-0 text-[24px]/[32px] font-semibold tracking-[-0.96px]",
  "pwa:text-phone-detail pwa:font-heavy pwa:tracking-[-0.8px]",
]);

export const server = cva("m-0 flex min-w-0 items-center gap-2 text-[14px]/[20px] text-text-secondary pwa:text-phone-meta");

export const host = cva("truncate font-mono");

export const form = cva("grid gap-5");

export const fields = cva("grid gap-4");

export const input = cva("web:h-(--control-height-lg) web:text-[14px]");

/** The password field holds its show/hide button; the text never runs under it. */
export const secret = cva("relative");

export const secretInput = cva("pr-11 pwa:pr-12");

export const reveal = cva([
  "absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-sm border-0 bg-transparent p-0",
  "cursor-pointer text-text-muted hover:text-text focus-visible:shadow-focus focus-visible:outline-none",
  "pwa:right-2 pwa:size-9 pwa:rounded-full",
  "transition-colors duration-(--duration-state) ease-standard motion-reduce:transition-none",
]);

export const hint = cva("m-0 flex items-center gap-1.5 text-[13px]/[18px] text-warning-text");

/** One message for the whole form, above the button, where the eye goes next. */
export const alert = cva([
  "m-0 flex items-start gap-2 rounded-sm border border-solid border-danger bg-danger-bg px-3 py-2.5",
  "text-[14px]/[20px] text-danger-text pwa:rounded-cover pwa:corner-squircle",
]);

export const alertIcon = cva("mt-0.5 flex-none");

export const submit = cva("w-full");

export const spinner = cva("animate-spin motion-reduce:animate-none");

export const note = cva("m-0 text-center text-[13px]/[18px] text-text-muted pwa:text-phone-meta");

export const footer = cva("m-0 text-center text-[12px]/[16px] text-text-muted pwa:text-phone-meta");

export const version = cva("font-mono");
