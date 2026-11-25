import { cva } from "class-variance-authority";

/**
 * InsetList: a titled group of rows. Flat bordered card on the web, one glass
 * card on the PWA (≤960px). The row and its parts are exported as `cva` maps so
 * pages that build their own rows (History, Open tabs, Devices) share them.
 *
 * Hooks are attributes: `data-leading` (a 32px leading box, so the separator
 * insets past it), `data-destructive`, `data-inset-main` (the tappable area).
 */
export const insetList = cva("grid gap-2");

export const insetHeading = cva("flex items-center justify-between gap-3 px-4 pwa:px-0");

export const insetHeaderAction = cva("flex items-center text-[14px]");

export const insetGroup = cva([
  "m-0 list-none overflow-hidden p-0 pwa:overflow-visible",
  "web:rounded-md web:border web:border-solid web:border-border web:bg-surface",
]);

export const insetFooter = cva("m-0 px-4 text-[13px]/[18px] text-text-secondary pwa:px-0");

/** The group title. Literal 500 on every width, as before. */
export const insetHeader = cva(
  "m-0 text-[13px]/[18px] font-[500] text-text-secondary pwa:text-phone-section pwa:font-bold pwa:text-text",
);

/**
 * One row. The hairline separator is inset to the text edge (`--inset-sep`), and
 * it is hidden on the last row. A pressed tappable area tints the row.
 */
export const insetRow = cva([
  "relative flex min-h-12 items-center",
  "[transition:background-color_120ms_var(--as-ease-out)] motion-reduce:transition-none",
  "data-[leading=true]:[--inset-sep:calc(var(--space-4)_+_32px_+_var(--space-3))]",
  "web:not-last:after:absolute web:not-last:after:right-0 web:not-last:after:bottom-0",
  "web:not-last:after:left-[var(--inset-sep,var(--space-4))] web:not-last:after:h-px",
  "web:not-last:after:bg-border-subtle web:not-last:after:content-[''] web:not-last:after:pointer-events-none",
  "has-[a[data-inset-main]:active,button[data-inset-main]:active]:bg-hover",
  // Phone: no rules. The row is a rounded press target, pulled out by its own padding so the text keeps the page gutter.
  "pwa:-mx-3 pwa:min-h-14 pwa:rounded-cover pwa:corner-squircle",
  "pwa:has-[a[data-inset-main]:active,button[data-inset-main]:active]:bg-field",
]);

/** The tappable (or plain) area of a row. */
export const insetMain = cva(
  [
    "flex w-full min-h-12 min-w-0 flex-1 items-center gap-3 border-none bg-transparent px-4 py-2 pwa:min-h-14 pwa:rounded-cover pwa:corner-squircle pwa:px-3",
    "text-left text-text no-underline",
    "focus-visible:[outline:none] focus-visible:[box-shadow:inset_var(--focus-ring)]",
  ],
  {
    variants: {
      interactive: {
        true: [
          "cursor-pointer [-webkit-tap-highlight-color:transparent]",
          "pwa:[transition:background-color_160ms_var(--ease-out)] pwa:active:bg-hover",
        ],
        false: "",
      },
    },
    defaultVariants: { interactive: false },
  },
);

export const insetLeading = cva(
  "grid size-8 flex-[0_0_32px] place-items-center text-text-secondary pwa:size-10 pwa:flex-[0_0_40px] pwa:rounded-full pwa:bg-field",
);

export const insetText = cva("grid min-w-0 flex-1 gap-0.5");

export const insetTitle = cva("overflow-hidden text-[16px]/[22px] text-ellipsis whitespace-nowrap", {
  variants: { destructive: { true: "text-danger-text", false: "" } },
  defaultVariants: { destructive: false },
});

export const insetSubtitle = cva(
  "overflow-hidden text-[13px]/[18px] text-ellipsis whitespace-nowrap text-text-secondary",
);

export const insetTrailing = cva(
  "inline-flex flex-[0_0_auto] items-center gap-2 text-[15px]/[20px] text-text-secondary",
);

export const insetChevron = cva("flex-[0_0_auto] text-text-muted pwa:text-ios-fill");

export const insetAccessory = cva("flex flex-[0_0_auto] items-center pr-2 pwa:pr-3");
