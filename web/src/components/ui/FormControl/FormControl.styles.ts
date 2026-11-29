import { cva } from "class-variance-authority";

/**
 * A text input, textarea or select. The old token classes `as-input` and
 * `as-select`, now utilities: 1px border, surface fill, hover edge, danger edge
 * when `aria-invalid`, and the Geist focus ring (the control suppresses the
 * native outline). Size: 32px tall at 14px, 44px minimum on phones (≤600px);
 * then 13px on the web, 16px on touch so iOS does not zoom on focus, and
 * 36px / 14px inside a dialog or sign-in panel (`data-large-controls`).
 *
 * On a touch laptop (web layout and coarse pointer) the 13px wins, as it did.
 * `[&:hover]` (not `hover:`) keeps the old rule, which was not limited to
 * devices with a real pointer.
 */
/** The look shared by every field, without the size steps below. */
export const controlBase = cva([
  "h-(--control-height-md) w-full rounded-sm border border-solid border-border bg-surface px-(--input-padding-x) py-0 font-sans text-[14px]/[20px] text-text",
  "transition-[border-color,background-color] duration-(--duration-state) ease-standard placeholder:text-text-muted",
  "[&:hover:not([aria-invalid=true])]:border-border-strong aria-[invalid=true]:border-danger focus-visible:[outline:none] focus-visible:shadow-focus",
  "max-[600px]:min-h-11 pwa:rounded-full",
  // Inside `[data-flat-controls]` (screens outside the app, such as sign in) the field keeps the Geist
  // input shape on the phone too: the `input` token's radius (rounded.sm), not the capsule.
  "pwa:in-data-flat-controls:rounded-sm",
  // Inside a glass sheet the field is a see-through fill with a glass edge, not an opaque grey slab.
  "pwa:in-data-glass-panel:border-glass-edge pwa:in-data-glass-panel:bg-ios-fill-tertiary",
]);

export const formControl = cva([
  controlBase(),
  "coarse:text-[16px] web:text-[13px] web:coarse:text-[13px]",
  "web:in-data-large-controls:h-(--control-height-lg) web:in-data-large-controls:text-[14px]",
  "web:coarse:in-data-large-controls:text-[14px]",
]);

/** A label above its control (the old `as-field` / `as-label` / `as-error`). */
export const field = cva("grid gap-2");

export const label = cva("text-[14px]/[20px] font-medium text-text");

export const fieldError = cva("text-[13px]/[18px] text-danger-text");
