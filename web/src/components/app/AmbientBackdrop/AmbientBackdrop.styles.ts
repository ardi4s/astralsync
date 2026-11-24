import { cva } from "class-variance-authority";

/**
 * Fixed layer behind the app (mounted only at ≤960px), built from recent
 * covers. Layers, bottom to top: a neutral gradient, the blurred cover canvas,
 * and a theme scrim. The scrim keeps label text on glass at ≥4.5:1 over any
 * cover: light mode lays a 40% white veil, dark mode a 66% black veil
 * (`--geist-ios-backdrop-scrim`), and the glass fills add their own tint.
 *
 * The cover layer's saturation (1.5) must match `BACKDROP_SATURATION` in
 * AmbientBackdrop.tsx.
 */
export const ambient = cva([
  "pointer-events-none fixed inset-0 -z-1 block overflow-hidden",
  "bg-[linear-gradient(to_bottom,var(--geist-ios-backdrop-fallback-top),var(--geist-ios-backdrop-fallback-bottom))]",
  "after:absolute after:inset-0 after:bg-(--geist-ios-backdrop-scrim) after:content-['']",
]);

export const ambientLayer = cva("absolute -inset-6 bg-cover bg-center bg-no-repeat [filter:blur(14px)_saturate(1.5)]");
