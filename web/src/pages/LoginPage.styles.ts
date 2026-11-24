import { cva } from "class-variance-authority";

/**
 * Sign-in form. The fields keep the shared `as-field`, `as-label`, `as-input`
 * and `as-error` classes (design-tokens components.css, used by other pages
 * until task 9). On the web the sign-in inputs are one step larger (36px, 14px),
 * the old `.as-login__panel .as-input` rule.
 */
export const form = cva("mt-6 grid gap-4");

export const input = cva("web:h-(--control-height-lg) web:text-[14px]");

export const footer = cva("mt-4 text-center text-[12px]/[16px] text-text-muted");
