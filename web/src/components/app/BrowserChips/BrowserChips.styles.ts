import { cva } from "class-variance-authority";
import { chip as scopeChip, chipPill as scopePill, chips as scopeChips } from "../SearchScopeChips/SearchScopeChips.styles";

/**
 * The browser chips are the Search scope chips (one row of capsules, the chosen one
 * yellow) with the row count after the name in tabular figures. Sharing the classes keeps
 * the two rows identical when they sit on the same screen.
 */
export const chips = scopeChips;

export const chipPill = scopePill;

export const chip = cva([scopeChip(), "gap-2 whitespace-nowrap"]);

export const count = cva("font-mono text-[13px]/[18px] font-normal tabular-nums opacity-70");
