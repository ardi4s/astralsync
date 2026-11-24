import { cva } from "class-variance-authority";

/**
 * The form's fields use the shared `as-field`, `as-label`, `as-input`, `as-select`
 * and `as-error` classes from the design-token package (the sign-in form does
 * too); only the layout around them is utilities.
 */
export const form = cva("grid gap-4");

export const optional = cva("text-text-secondary");
