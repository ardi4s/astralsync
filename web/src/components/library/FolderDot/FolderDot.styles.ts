import { cva } from "class-variance-authority";

/** A 6px dot that carries the folder in a badge; Inbox is the info tint. */
export const folderDot = cva("size-1.5 flex-none rounded-full bg-text-muted data-[folder=inbox]:bg-info");
