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

/** The logo, without a tile. */
export const brandTile = cva("grid size-8 place-items-center");

export const brandName = cva("text-[20px]/[28px] web:text-heading font-semibold tracking-[-0.4px] pwa:font-bold");

export const card = cva([
  "grid gap-6 rounded-md border border-solid border-border bg-bg p-6 shadow-raised",
  "web:p-8",
]);

export const header = cva("grid gap-1.5");

export const title = cva("m-0 text-[20px]/[28px] web:text-title font-semibold tracking-[-0.4px] pwa:font-bold");

export const description = cva("m-0 text-ui text-text-secondary pwa:text-[15px]/[22px]");

/** The public demo account (R16.11): a quiet panel inside the card, above the fields. */
export const demo = cva("m-0 grid gap-3 rounded-sm border border-solid border-border bg-surface p-4");

export const demoTitle = cva("m-0 text-ui font-medium web:font-medium");

export const demoAccount = cva("m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1");

export const demoLabel = cva("m-0 text-ui text-text-secondary");

/** Values stay selectable and in Geist Mono, like codes elsewhere. */
export const demoValue = cva("m-0 min-w-0 break-all font-mono text-ui text-text select-text");

export const demoNote = cva("m-0 text-ui-sm text-text-muted");

export const form = cva("grid gap-5");

export const fields = cva("grid gap-4");

/**
 * The field's shape, height and padding come from FormControl and its tokens; the form sets
 * `data-flat-controls` (on the screen), so the phone keeps the Geist input radius and border
 * colours instead of the capsule and the iOS separator.
 */
export const input = cva("web:h-(--control-height-lg) web:text-ui");

/** The password field holds its show/hide button; the text never runs under it. */
export const secret = cva("relative");

export const secretInput = cva("pr-11");

export const reveal = cva([
  "absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-sm border-0 bg-transparent p-0",
  "cursor-pointer text-text-muted hover:text-text focus-visible:shadow-focus focus-visible:outline-none",
  "transition-colors duration-(--duration-state) ease-standard motion-reduce:transition-none",
]);

export const hint = cva("m-0 flex items-center gap-1.5 text-ui-sm text-warning-text");

/** One message for the whole form, above the button, where the eye goes next. */
export const alert = cva([
  "m-0 flex items-start gap-2 rounded-sm border border-solid border-danger bg-danger-bg px-3 py-2.5",
  "text-ui text-danger-text",
]);

export const alertIcon = cva("mt-0.5 flex-none");

/** The black button of the reference on the phone too (the phone's primary is otherwise a blue capsule). */
export const submit = cva([
  "w-full",
  "pwa:border-transparent pwa:bg-text pwa:text-bg",
]);

export const spinner = cva("animate-spin motion-reduce:animate-none");

export const note = cva("m-0 text-center text-ui-sm text-text-muted");

export const footer = cva("m-0 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-meta text-text-muted");

export const mono = cva("font-mono");
