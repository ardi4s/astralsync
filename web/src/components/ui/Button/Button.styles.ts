import { cva, type VariantProps } from "class-variance-authority";

/**
 * Button: flat Geist on the web (≥961px), an iOS pill on the PWA (≤960px).
 *
 * Context, set by the container rather than the caller:
 * - `[data-large-controls]` (dialog panel, sign-in panel): 36px on the web.
 * - `[data-dialog-footer]` at ≤640px, `[data-stretch-buttons]` on the PWA: full width.
 *
 * PWA buttons have 20px of side padding (24px large) so a label never touches the capsule edge;
 * the old rule used an undefined `--space-5` and left it at 0 (owner report 2026-11-28).
 * The press scale on the PWA is `motion` (usePress in Button.tsx).
 */
export const button = cva(
  [
    "inline-flex items-center justify-center gap-2 border border-solid whitespace-nowrap no-underline font-sans",
    // An icon keeps its size: a narrow button must never squeeze it to nothing.
    "[&_svg]:shrink-0",
    // Phone: a label that is too long for the row wraps inside the capsule instead of spilling out of it.
    "pwa:h-auto pwa:max-w-full pwa:whitespace-normal pwa:text-center",
    "font-medium focus-visible:outline-none focus-visible:shadow-focus",
    "web:transition-[background-color,border-color,color,transform] web:duration-(--duration-state) web:ease-standard web:motion-reduce:transition-none",
    // Web press: a restrained 2% dip. The phone scales with `motion` (usePress).
    "web:not-disabled:active:[transform:scale(0.98)] web:motion-reduce:not-disabled:active:[transform:none]",
    "pwa:[transition:opacity_160ms_var(--ease-out),background-color_160ms_var(--ease-out)]",
    "web:rounded-sm pwa:rounded-full pwa:font-semibold pwa:[-webkit-tap-highlight-color:transparent]",
    // `[data-flat-controls]`: the Geist button shape on the phone too (the button token's rounded.sm).
    "pwa:in-data-flat-controls:rounded-sm",
    "web:in-data-large-controls:h-(--control-height-lg) web:in-data-large-controls:text-[14px]",
    "max-[640px]:in-data-dialog-footer:w-full pwa:in-data-stretch-buttons:w-full",
    "disabled:border-transparent aria-disabled:border-transparent disabled:text-text-disabled aria-disabled:text-text-disabled",
    "web:disabled:bg-disabled-bg web:aria-disabled:bg-disabled-bg",
    "pwa:disabled:bg-ios-fill-tertiary pwa:aria-disabled:bg-ios-fill-tertiary pwa:disabled:shadow-none pwa:aria-disabled:shadow-none",
  ],
  {
    variants: {
      variant: {
        primary: [
          "border-primary bg-primary text-on-primary pwa:border-transparent",
          "web:not-disabled:hover:border-primary-hover web:not-disabled:hover:bg-primary-hover",
          "web:not-disabled:active:border-primary-active web:not-disabled:active:bg-primary-active",
          "pwa:not-disabled:active:brightness-92",
        ],
        secondary: [
          "web:border-border web:bg-surface text-text",
          "web:not-disabled:hover:bg-hover web:not-disabled:active:bg-active",
          "pwa:border-glass-edge pwa:glass-thin pwa:shadow-glass-rim pwa:text-ios-tint-text",
          "pwa:not-disabled:active:bg-ios-fill-tertiary",
        ],
        tertiary: [
          "border-transparent bg-transparent text-text pwa:text-ios-tint-text",
          "web:not-disabled:hover:bg-hover pwa:not-disabled:active:bg-ios-fill-quaternary",
        ],
        danger: [
          "border-danger bg-danger text-on-danger pwa:border-transparent",
          "web:not-disabled:hover:brightness-90",
        ],
      },
      size: {
        sm: [
          "h-(--control-height-sm) px-(--control-padding-sm)",
          "web:text-copy-13 pwa:min-h-9 pwa:px-4 pwa:py-1.5 pwa:text-[15px]/[22px]",
        ],
        md: [
          "h-(--control-height-md) px-(--control-padding-md)",
          "web:text-copy-13 pwa:min-h-11 pwa:px-5 pwa:py-2.5 pwa:text-[16px]/[22px]",
        ],
        lg: [
          "h-(--control-height-lg) px-(--control-padding-lg)",
          "web:text-[14px]/[18px] pwa:min-h-[50px] pwa:px-6 pwa:py-3 pwa:text-[16px]/[22px]",
        ],
      },
      /** A button that holds only an icon (with an aria-label): square, the height of its size, no side padding. */
      icon: { true: "aspect-square flex-none px-0 py-0 pwa:px-0 pwa:py-0", false: "" },
    },
    compoundVariants: [
      { icon: true, size: "sm", class: "w-(--control-height-sm) pwa:w-9" },
      { icon: true, size: "md", class: "w-(--control-height-md) pwa:w-11" },
      { icon: true, size: "lg", class: "w-(--control-height-lg) pwa:w-[50px] pwa:h-[50px]" },
    ],
    defaultVariants: { variant: "secondary", size: "md", icon: false },
  },
);

export type ButtonVariants = VariantProps<typeof button>;
