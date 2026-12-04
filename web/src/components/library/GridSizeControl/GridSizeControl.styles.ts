import { cva } from "class-variance-authority";

export const gridSize = cva("flex items-center gap-2");

export const gridSizeLabel = cva("text-ui-sm text-text-secondary");

export const gridSizeSlider = cva("w-[120px] cursor-pointer accent-primary");

export const gridSizeValue = cva("min-w-[1ch] font-mono text-ui-sm text-text tabular-nums");
