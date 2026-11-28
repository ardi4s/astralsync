import { cva } from "class-variance-authority";
import {
  brand as screenBrand,
  brandName as screenBrandName,
  description as screenDescription,
  panel as screenPanel,
  title as screenTitle,
} from "../components/app/StandaloneScreen/StandaloneScreen.styles";

/**
 * The share target: the standalone screen (`StandaloneScreen`) with a status
 * line, the shared link, and actions inside the same card the sign-in page uses.
 */
export const column = cva("w-[min(520px,100%)]");

export const brand = screenBrand;

export const brandName = screenBrandName;

export const panel = screenPanel;

export const description = screenDescription;

export const shareTitle = cva(`mt-4 ${screenTitle()}`);

export const status = cva(
  [
    "mt-4 flex items-center gap-2 text-[14px]/[20px] text-text [&_svg]:flex-none",
    "data-[state=saved]:text-success-text data-[state=warning]:text-warning-text data-[state=danger]:text-danger-text",
    // Phone: colour is a fill with its own ink, never text on the page.
    "pwa:w-fit pwa:rounded-full pwa:bg-field pwa:px-3 pwa:py-1.5 pwa:font-semibold",
    "pwa:data-[state=saved]:bg-live pwa:data-[state=saved]:text-on-live",
    "pwa:data-[state=warning]:bg-attention pwa:data-[state=warning]:text-on-attention",
    "pwa:data-[state=danger]:bg-danger pwa:data-[state=danger]:text-on-danger",
  ],
);

export const url = cva([
  "mt-4 block rounded-sm border border-solid border-border bg-code-bg px-3 py-2",
  "font-mono text-[12px]/[18px] text-text-secondary break-all",
  "pwa:rounded-cover pwa:corner-squircle pwa:border-transparent pwa:bg-field pwa:px-4 pwa:py-3",
]);

export const actions = cva("mt-6 flex flex-wrap gap-2");

export const footnote = cva("mt-4 text-[12px]/[16px] text-text-muted");

/** Tags for the saved link: added after the save, so the share stays one tap. */
export const tagForm = cva("mt-6 grid gap-3");
