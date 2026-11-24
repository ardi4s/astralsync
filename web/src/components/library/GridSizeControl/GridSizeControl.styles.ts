import { cva } from "class-variance-authority";

export const gridSize = cva("flex items-center gap-2");

export const gridSizeLabel = cva("text-[13px]/[18px] text-text-secondary");

export const gridSizeSlider = cva("w-[120px] cursor-pointer accent-primary");

export const gridSizeValue = cva("min-w-[1ch] font-mono text-[13px]/[18px] text-text tabular-nums");
