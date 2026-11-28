import { cva } from "class-variance-authority";
import { chip as scopeChip, chips as scopeChips } from "../SearchScopeChips/SearchScopeChips.styles";

/**
 * Home's tags: the same capsule row as the Search scope and browser chips, but each
 * chip is a link to the bookmarks with that tag, so none is ever "selected" (no yellow),
 * and each wears its tag's colour (`tagTone`). The count follows the name in tabular
 * figures, like the browser chips.
 */
export const chips = scopeChips;

export const chip = cva([scopeChip(), "gap-2 whitespace-nowrap no-underline"]);

export const hash = cva("font-mono opacity-60");

export const count = cva("font-mono text-[13px]/[18px] font-normal tabular-nums opacity-70");
