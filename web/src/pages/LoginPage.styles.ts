import { cva } from "class-variance-authority";

/**
 * Sign-in form. The fields use the shared `field`, `label`, `formControl` and
 * `fieldError` styles (`components/ui/FormControl`). On the web the sign-in
 * inputs are one step larger (36px, 14px).
 */
export const form = cva("mt-6 grid gap-4");

export const input = cva("web:h-(--control-height-lg) web:text-[14px]");

export const footer = cva("mt-4 text-center text-[12px]/[16px] text-text-muted");
