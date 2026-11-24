import { cva } from "class-variance-authority";

/**
 * The form's fields use the shared `field`, `label`, `formControl` and
 * `fieldError` styles (`components/ui/FormControl`); the layout around them is
 * utilities.
 */
export const form = cva("grid gap-4");

export const optional = cva("text-text-secondary");
