import { cva } from "class-variance-authority";

/**
 * The library page: one column. On the phone the folder rail sits above the
 * list; on the web the folders are chips in the filter bar. (History and Open
 * tabs still use the legacy `.as-library` rules until task 9.)
 */
export const library = cva("grid grid-cols-[minmax(0,1fr)] [align-items:start] gap-6");

export const libraryMain = cva("grid min-w-0 gap-3");
