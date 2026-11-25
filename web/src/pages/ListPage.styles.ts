import { cva } from "class-variance-authority";

/**
 * Layout of the full-width list pages on the web (History, Open tabs): one
 * column, the filter bar and the content stacked with a 12px gap. (The Library
 * has its own rail layout in `BookmarksPage.styles.ts`.)
 */
export const listPage = cva("grid grid-cols-[minmax(0,1fr)] [align-items:start] gap-6");

export const listMain = cva("grid min-w-0 gap-3");

/** The quiet line under a phone list. */
export const footnote = cva("m-0 pt-6 text-[13px]/[18px] text-text-secondary");
