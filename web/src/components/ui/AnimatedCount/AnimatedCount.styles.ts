import { cva } from "class-variance-authority";

/** `animate-count-in` lives in theme/animation.css; it plays only after the first render. */
export const animatedCount = cva(
  "inline-block web:data-[animate=true]:animate-count-in motion-reduce:data-[animate=true]:animate-none",
);
