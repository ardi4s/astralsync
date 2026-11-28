import { cva } from "class-variance-authority";

/**
 * A site icon. While it is missing or failed to load: a grey square on the web, and on
 * the phone a small globe (a grey square there reads as a broken image).
 */
export const favicon = cva("block flex-none rounded-[2px] object-contain", {
  variants: { placeholder: { true: "grid place-items-center bg-border pwa:bg-transparent pwa:text-text-muted", false: "" } },
  defaultVariants: { placeholder: false },
});

/** The globe is only drawn on the phone. */
export const globe = "web:hidden";
