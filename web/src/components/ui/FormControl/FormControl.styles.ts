import { cva } from "class-variance-authority";

/**
 * Text size and height of a form control that wears the token classes
 * `as-input` or `as-select` (design-tokens components.css, shared with the
 * extension): 13px on the web, 16px on touch so iOS does not zoom on focus, and
 * 36px / 14px inside a dialog or sign-in panel (`data-large-controls`). The
 * token classes keep the border, colour and focus ring.
 *
 * On a touch laptop (web layout and coarse pointer) the 13px wins, as it did.
 */
export const formControl = cva([
  "coarse:text-[16px] web:text-[13px] web:coarse:text-[13px]",
  "web:in-data-large-controls:h-(--control-height-lg) web:in-data-large-controls:text-[14px]",
  "web:coarse:in-data-large-controls:text-[14px]",
]);
