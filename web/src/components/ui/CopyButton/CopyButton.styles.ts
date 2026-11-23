import { cva } from "class-variance-authority";

/**
 * The icon and the label each stack two faces in one grid cell, so the button
 * never changes width. The faces move with `motion` (CopyButton.tsx).
 * The button itself is styled by `Button`.
 */
export const copyIcons = cva("inline-grid overflow-hidden");
export const copyIdle = cva("grid [grid-area:1/1] place-items-center");
export const copyDone = cva("grid [grid-area:1/1] place-items-center text-success");
export const copyLabels = cva("inline-grid overflow-hidden");
export const copyLabel = cva("[grid-area:1/1]");
