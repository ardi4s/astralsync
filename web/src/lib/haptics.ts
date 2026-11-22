export type HapticKind = "light" | "success" | "warning";

/** Vibration patterns in ms. Kept short: a tick, a double tap, a firmer double tap. */
const PATTERNS: Record<HapticKind, number | number[]> = {
  light: 10,
  success: [12, 40, 12],
  warning: [24, 50, 24],
};

export function hapticPattern(kind: HapticKind): number | number[] {
  return PATTERNS[kind];
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Small tactile confirmation. A no-op where `navigator.vibrate` is missing (iOS Safari,
 * desktop) or when the user asked for reduced motion. Returns true when it fired.
 */
export function haptic(kind: HapticKind): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  if (prefersReducedMotion()) return false;
  try {
    return navigator.vibrate(hapticPattern(kind));
  } catch {
    return false;
  }
}
