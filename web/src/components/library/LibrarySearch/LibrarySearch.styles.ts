import { cva } from "class-variance-authority";

/**
 * The library's search field, shown in the phone navigation bar's search slot.
 * The slot (`as-page-search` in PageHeader) still styles the `as-input` as an iOS
 * search pill until task 9 moves the other search field.
 */
export const searchForm = cva("w-[min(420px,100%)]");

export const searchBox = cva("relative");

export const searchIcon = cva("pointer-events-none absolute top-1/2 left-3 text-text-muted [transform:translateY(-50%)]");

export const searchInput = cva("pl-9");
