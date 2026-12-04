import { cva } from "class-variance-authority";
import { chip as scopeChip } from "../SearchScopeChips/SearchScopeChips.styles";

/**
 * Home's tags: every tag of the vault, as the same capsules as the Search scope and browser
 * chips (same height, padding and type), but each chip is a link to the bookmarks with that tag,
 * so none is ever "selected" (no yellow), and each wears its tag's colour (`tagTone`). The count
 * follows the name in tabular figures, like the browser chips. The chips wrap onto as many rows
 * as they need instead of scrolling sideways, 8px apart both across and down.
 * Web: the desktop control size (32px, 12px side padding, 13px type, regular weight).
 */
export const chips = cva("m-0 flex list-none flex-wrap gap-2 p-0");

export const chip = cva([scopeChip(), "gap-2 whitespace-nowrap no-underline web:h-8 web:px-3 web:text-ui web:font-medium"]);

export const hash = cva("font-mono opacity-60");

export const count = cva("font-mono text-ui-sm font-normal tabular-nums opacity-70");
