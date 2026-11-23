import { cva } from "class-variance-authority";

/**
 * InsetList: a titled group of rows. Flat bordered card on the web, one glass
 * card on the PWA (≤960px).
 *
 * The rows are not migrated yet. Pages build their own rows from the same parts
 * (History, Open tabs and Devices pass `children`) and page rules reach into
 * them (`.as-ephemeral .as-inset__row`, `.as-devices__row`, the page-appear
 * stagger in motion.css), so the row and its parts keep their legacy
 * `.as-inset__*` classes until the pages move (tasks 8 and 9). The same goes
 * for `as-inset__header`, which `.as-ephemeral .as-inset__header` restyles.
 */
export const insetList = cva("grid gap-2");

export const insetHeading = cva("flex items-center justify-between gap-3 px-4");

export const insetHeaderAction = cva("flex items-center text-[14px]");

export const insetGroup = cva([
  "m-0 list-none overflow-hidden border border-solid border-border bg-surface p-0 rounded-md",
  "pwa:rounded-lg pwa:border-glass-edge pwa:glass-card pwa:shadow-glass-card",
]);

export const insetFooter = cva("m-0 px-4 text-[13px]/[18px] text-text-secondary");

/** Legacy hooks, see above. */
export const insetLegacy = {
  header: "as-inset__header",
  row: "as-inset__row",
  main: "as-inset__main",
  pressable:
    "pwa:[-webkit-tap-highlight-color:transparent] pwa:[transition:background-color_160ms_var(--ease-out)] pwa:active:bg-hover",
  leading: "as-inset__leading",
  text: "as-inset__text",
  title: "as-inset__title",
  subtitle: "as-inset__subtitle",
  trailing: "as-inset__trailing",
  chevron: "as-inset__chevron",
  accessory: "as-inset__accessory",
} as const;
