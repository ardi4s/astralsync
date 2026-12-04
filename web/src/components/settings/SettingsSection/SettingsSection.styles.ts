import { cva } from "class-variance-authority";

/**
 * Settings sections and their content blocks. On the web a section is a
 * titled block with a hairline under it; on the phone (≤960px) the nav bar names
 * the sub page, so its own title is hidden, and the alert, code block and steps
 * become soft filled blocks without rules.
 */
export const sectionBlock = cva(
  "grid gap-4 web:border-b web:border-solid web:border-b-border web:pb-8 web:last:[border-bottom:0] pwa:pb-6",
);

export const sectionTitle = cva("text-heading font-semibold tracking-[-0.4px]", {
  variants: { hidden: { true: "hidden", false: "" } },
  defaultVariants: { hidden: false },
});

export const sectionDescription = cva("max-w-[680px] text-ui text-text-secondary");

/** Phone: a soft filled block, no card, no border, no glass. */
const soft = "pwa:rounded-lg pwa:border-0 pwa:bg-field";

export const alert = cva(
  `flex items-start gap-2 rounded-sm border border-solid border-info bg-info-bg p-3 text-ui text-info-text ${soft}`,
);

export const codeBlock = cva(
  `overflow-x-auto rounded-sm border border-solid border-border bg-code-bg p-3 font-mono text-meta-lg whitespace-pre-wrap text-text-secondary [word-break:break-word] ${soft}`,
);

/** The stitched seam: a dashed border (the strong border token) on the draggable bookmarklet. */
export const bookmarklet = cva([
  "inline-flex min-h-(--control-height-md) items-center gap-2 rounded-sm border border-dashed border-border-strong",
  "bg-bg-subtle px-3 font-mono text-ui-sm text-text no-underline",
  "pwa:rounded-full pwa:border-0 pwa:bg-field",
]);

export const help = cva("text-ui-sm text-text-secondary");

export const mono = cva("font-mono tabular-nums");
