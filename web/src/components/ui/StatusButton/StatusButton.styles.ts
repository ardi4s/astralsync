import { cva } from "class-variance-authority";

/**
 * StatusButton's three faces share one grid cell and slide through
 * `.as-status-button*` rules in app.css (keyed on `data-status`). Those stay
 * until task 4 replaces them with the `motion` library. The success colour for
 * a secondary button is a utility, so it does not depend on `.as-button--secondary`.
 */
export const statusButton = cva("as-status-button", {
  variants: { secondary: { true: "data-[status=success]:text-success", false: "" } },
  defaultVariants: { secondary: false },
});
export const statusStack = cva("as-status-button__stack");
export const statusFace = cva("as-status-button__face", {
  variants: {
    face: {
      idle: "as-status-button__face--idle",
      pending: "as-status-button__face--pending",
      success: "as-status-button__face--success",
    },
  },
});
export const statusCheck = cva("as-status-button__check");
