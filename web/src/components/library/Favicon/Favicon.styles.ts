import { cva } from "class-variance-authority";

/** A site icon, or a grey square while it is missing or failed to load. */
export const favicon = cva("block flex-none rounded-[2px] object-contain", {
  variants: { placeholder: { true: "bg-border", false: "" } },
  defaultVariants: { placeholder: false },
});
