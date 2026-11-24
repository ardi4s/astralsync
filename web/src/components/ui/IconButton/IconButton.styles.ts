import { cva, type VariantProps } from "class-variance-authority";

/**
 * A square icon-only button (dialog close, toast dismiss, sidebar toggle).
 * Quiet until hovered. 44px on touch and on phone-width windows; a circle on
 * the PWA (≤960px).
 */
export const iconButton = cva(
  [
    "inline-grid place-items-center rounded-sm border border-solid border-transparent bg-transparent text-text-secondary",
    "hover:bg-hover hover:text-text max-[600px]:size-11 coarse:min-h-11 coarse:min-w-11",
    "pwa:rounded-full pwa:hover:bg-ios-fill-quaternary",
  ],
  {
    variants: {
      size: {
        md: "size-(--control-height-md)",
        sm: "size-(--control-height-sm)",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type IconButtonVariants = VariantProps<typeof iconButton>;
