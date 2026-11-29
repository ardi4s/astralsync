import { cva } from "class-variance-authority";

/**
 * Sign in, in the shadcn "login" pattern with Geist: a muted page, the brand above one card,
 * the card with title, description, fields and a full-width button. The same look on the web and
 * the phone (owner request 2026-11-29): square-cornered fields and a black button, not the phone's
 * capsules, because this screen is outside the app. Colours are the semantic tokens only.
 *
 * The muted page is the hover tint over the page colour, so it is a light grey in light mode and a
 * dark grey in dark mode, with the card in the page colour on top.
 */
export const screen = cva([
  "grid min-h-dvh place-items-center text-text",
  "[background:linear-gradient(var(--color-hover),var(--color-hover)),var(--color-bg)]",
  "px-4 py-10",
  "pwa:pt-[max(var(--space-10),calc(env(safe-area-inset-top)+var(--space-6)))]",
  "pwa:pb-[max(var(--space-10),calc(env(safe-area-inset-bottom)+var(--space-6)))]",
]);

export const column = cva("grid w-full max-w-[400px] gap-6");

export const brand = cva("flex items-center justify-center gap-2.5 text-text no-underline");

/** The mark on a small inverted tile, as a product logo. */
export const brandTile = cva("grid size-8 place-items-center rounded-sm bg-text text-bg");

export const brandName = cva("text-[20px]/[28px] font-semibold tracking-[-0.4px] pwa:font-bold");

export const card = cva([
  "grid gap-6 rounded-md border border-solid border-border pwa:border-border-subtle bg-bg p-6 shadow-raised",
  "web:p-8",
]);

export const header = cva("grid gap-1.5");

export const title = cva("m-0 text-[20px]/[28px] font-semibold tracking-[-0.4px] pwa:font-bold");

export const description = cva("m-0 text-[14px]/[20px] text-text-secondary pwa:text-[15px]/[22px]");

export const form = cva("grid gap-5");

export const fields = cva("grid gap-4");

/** Square-cornered like the reference on every width (the phone's fields are capsules elsewhere). */
export const input = cva([
  "web:h-(--control-height-lg) web:text-[14px] pwa:rounded-sm pwa:min-h-11 pwa:px-3",
  "placeholder:text-text-muted",
]);

/** The password field holds its show/hide button; the text never runs under it. */
export const secret = cva("relative");

export const secretInput = cva("pr-11");

export const reveal = cva([
  "absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-sm border-0 bg-transparent p-0",
  "cursor-pointer text-text-muted hover:text-text focus-visible:shadow-focus focus-visible:outline-none",
  "transition-colors duration-(--duration-state) ease-standard motion-reduce:transition-none",
]);

export const hint = cva("m-0 flex items-center gap-1.5 text-[13px]/[18px] text-warning-text");

/** One message for the whole form, above the button, where the eye goes next. */
export const alert = cva([
  "m-0 flex items-start gap-2 rounded-sm border border-solid border-danger bg-danger-bg px-3 py-2.5",
  "text-[14px]/[20px] text-danger-text",
]);

export const alertIcon = cva("mt-0.5 flex-none");

/** The black button of the reference on the phone too (the phone's primary is otherwise a blue capsule). */
export const submit = cva([
  "w-full",
  "pwa:min-h-11 pwa:rounded-sm pwa:border-transparent pwa:bg-text pwa:text-bg pwa:text-[15px]/[20px]",
]);

export const spinner = cva("animate-spin motion-reduce:animate-none");

export const note = cva("m-0 text-center text-[13px]/[18px] text-text-muted");

export const footer = cva("m-0 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[12px]/[16px] text-text-muted");

export const mono = cva("font-mono");
