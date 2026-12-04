import { cva } from "class-variance-authority";

/**
 * Fields use the shared `field`, `label`, `formControl` and `fieldError`
 * styles (`components/ui/FormControl`). The tag editor is `TagInput`.
 */
export const form = cva("grid gap-4");

export const optional = cva("text-text-secondary");

export const address = cva("text-[12px] web:text-meta font-mono break-all text-text-secondary");

/**
 * The description box. It also carries `formControl`; the web dialog sets inputs to
 * 36px, which the box's 72px minimum height hides, as it always did.
 */
export const textarea = cva("h-auto min-h-[72px] resize-y py-2 leading-[20px] pwa:rounded-lg pwa:py-3 web:h-(--control-height-lg)");
