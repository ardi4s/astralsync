import { cva, type VariantProps } from "class-variance-authority";

/**
 * Badge: a small outlined label. Status variants are tinted; the neutral one is
 * a flat grey fill on the PWA (≤960px): content, so no glass and no outline. `ai` stays dashed and flat on both.
 * A badge that starts with a folder dot (`data-folder-dot`, `library/FolderDot`)
 * uses a 6px gap.
 */
export const badge = cva(
  [
    "inline-flex min-h-6 items-center gap-1 border border-solid px-2 py-px whitespace-nowrap",
    "text-[12px]/[16px] font-regular has-[>[data-folder-dot]]:gap-1.5",
    "web:rounded-sm pwa:rounded-full pwa:px-3",
  ],
  {
    variants: {
      variant: {
        neutral: "border-border text-text-secondary pwa:border-transparent pwa:bg-field pwa:font-semibold pwa:text-text",
        info: "border-transparent bg-info-bg text-info-text",
        success: "border-transparent bg-success-bg text-success-text",
        warning: "border-transparent bg-warning-bg text-warning-text",
        danger: "border-transparent bg-danger-bg text-danger-text",
        ai: "border-dashed border-border-strong bg-transparent text-text-secondary",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export type BadgeVariants = VariantProps<typeof badge>;
