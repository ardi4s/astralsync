import { cva } from "class-variance-authority";
import { chip as scopeChip } from "../SearchScopeChips/SearchScopeChips.styles";

/**
 * Home's tags: every tag of the vault, as the same capsules as the Search scope and browser
 * chips (same height, padding and type), but each chip is a link to the bookmarks with that tag,
 * so none is ever "selected" (no yellow), and each wears its tag's colour (`tagTone`). The count
 * follows the name in tabular figures, like the browser chips. The chips wrap onto as many rows
 * as they need instead of scrolling sideways, 8px apart both across and down.
 */
export const chips = cva("m-0 flex list-none flex-wrap gap-2 p-0");

export const chip = cva([scopeChip(), "gap-2 whitespace-nowrap no-underline"]);

export const hash = cva("font-mono opacity-60");

export const count = cva("font-mono text-[13px]/[18px] font-normal tabular-nums opacity-70");
