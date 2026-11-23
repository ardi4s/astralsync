import { cva } from "class-variance-authority";

/**
 * CopyButton is animated entirely by the keyframe/transition rules in app.css
 * (`.as-copy-button*`, keyed on `data-copied`). Its at-rest layout is part of
 * that animation, so the legacy classes stay until task 4 replaces them with
 * the `motion` library. The button itself is styled by `Button`.
 */
export const copyButton = cva("as-copy-button");
export const copyIcons = cva("as-copy-button__icons");
export const copyIdle = cva("as-copy-button__idle");
export const copyDone = cva("as-copy-button__done");
export const copyLabels = cva("as-copy-button__labels");
export const copyLabel = cva("as-copy-button__label", {
  variants: { done: { true: "as-copy-button__label--done", false: "" } },
  defaultVariants: { done: false },
});
