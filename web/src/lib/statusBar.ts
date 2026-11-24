/**
 * Status bar colour for the installed app. Android draws the status bar as one
 * solid `theme-color`; matching it to the top edge of the page is the closest a
 * PWA gets to edge-to-edge without hiding the status bar (`display: fullscreen`).
 */

export type Rgb = [number, number, number];

/** Parses `#rgb`, `#rrggbb` or `#rrggbbaa`. Alpha defaults to 1. */
export function parseHex(value: string): { rgb: Rgb; alpha: number } | null {
  const hex = value.trim().replace(/^#/, "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return null;
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const rgb: Rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
  const alpha = full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1;
  return { rgb, alpha };
}

/** CSS `saturate(amount)` on one colour (same matrix as the filter spec). */
export function saturate([r, g, b]: Rgb, amount: number): Rgb {
  const s = amount;
  const out: Rgb = [
    (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b,
    (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b,
    (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b,
  ];
  return out.map((c) => Math.round(Math.min(255, Math.max(0, c)))) as Rgb;
}

/** `top` painted over `base` with `alpha`. */
export function blend(base: Rgb, top: Rgb, alpha: number): Rgb {
  return base.map((c, i) => Math.round(top[i] * alpha + c * (1 - alpha))) as Rgb;
}

export function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Average colour of RGBA pixel data. */
export function averageRgb(data: Uint8ClampedArray): Rgb {
  let r = 0;
  let g = 0;
  let b = 0;
  const count = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
}

/** Sets every `theme-color` meta (both media variants) to `color`. */
export function setStatusBarColor(color: string): void {
  if (typeof document === "undefined" || !color) return;
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute("content", color));
}

/**
 * The colour for the status bar: the page's own `--color-bg` (at ≤960px that is
 * the iOS system background, wider it is the Geist background), as the browser
 * computes it for the current theme. `fallback` is used while the variable is empty.
 */
export function pickThemeColor(background: string | null | undefined, fallback: string): string {
  const value = (background ?? "").trim();
  return value || fallback;
}

/** Reads `--color-bg` from <html> and applies it to every `theme-color` meta. */
export function syncStatusBarColor(fallback = ""): void {
  if (typeof document === "undefined") return;
  const background = getComputedStyle(document.documentElement).getPropertyValue("--color-bg");
  setStatusBarColor(pickThemeColor(background, fallback));
}
