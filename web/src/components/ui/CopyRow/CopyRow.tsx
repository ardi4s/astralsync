import type { ReactNode } from "react";
import { cva } from "class-variance-authority";

const copyRow = cva("flex flex-wrap items-center gap-2");

/** A row of copy buttons (and the link they copy). */
export function CopyRow({ children }: { children: ReactNode }) {
  return <div className={copyRow()}>{children}</div>;
}
