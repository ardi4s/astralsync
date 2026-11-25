/**
 * Physical "liquid glass" maps for an SVG filter: how light bends through a slab of glass
 * whose rim is a convex squircle, and where a specular highlight sits on that rim.
 *
 * The method (Snell's law over a squircle height profile, a displacement map normalised by
 * its largest shift, and an edge-lit specular map) follows the open source demo
 * https://liquidglass.archisvaze.com (github.com/archisvaze/liquid-glass, MIT licence,
 * Copyright (c) archisvaze). This is a typed rewrite for arbitrary sizes, not a copy of
 * the file; the numbers it was tuned with (IOR 3, a slab 0.75 of the box height, specular
 * saturation 12) are the ones of the owner's reference export: at 280x80 with a 40px radius
 * it gives a displacement scale of 173.535, the same as that export.
 *
 * Two RGBA images come out, both `width x height`:
 * - displacement: R and G hold the sideways shift (128 = none), scaled so that `scale`
 *   (returned alongside) is the largest shift in px, for `feDisplacementMap`;
 * - specular: white rim light, brightest where the rim faces the light, for `feImage`.
 * Chromium only (it is used through `backdrop-filter: url(#id)`).
 */

export const GLASS_IOR = 3;
/** The slab is this share of the shorter side (60 at the reference's 80px), within the limits below. */
export const GLASS_THICKNESS_RATIO = 0.75;
export const GLASS_THICKNESS_MAX = 60;
export const GLASS_THICKNESS_MIN = 24;
export const GLASS_BEZEL_MAX = 60;
/**
 * How far the rim pushes the backdrop, as a share of the physical shift (the demo's "Scale Ratio").
 * 1 is the reference at 280x80; the bars here are 44 to 62px tall, so the same shift is far
 * more violent than it looks at 80px, and text under the rim breaks into slivers.
 */
export const GLASS_SCALE_RATIO = 0.5;
/**
 * Gaussian blur of the backdrop before it is refracted, in px (the demo's "Blur"; its default is 0.3 and
 * the owner's export used 0). Blurring first keeps the bend at the rim sharp and only softens the middle.
 */
export const GLASS_BLUR = 1;
/** Saturation of the refracted rim (the reference export uses 12) and the opacity of the highlight. */
export const SPECULAR_SATURATION = 12;
export const SPECULAR_OPACITY = 1;
/** Direction the light comes from, in radians (60 degrees, as in the reference). */
const LIGHT_ANGLE = Math.PI / 3;

/** Height of the glass surface across the bezel: 0 at the outer edge, 1 where the slab is full thickness. */
export function squircleHeight(x: number): number {
  return Math.pow(1 - Math.pow(1 - x, 4), 0.25);
}

export type GlassShape = {
  width: number;
  height: number;
  /** Corner radius in px; clamped to half the shorter side. */
  radius: number;
};

export type GlassParams = {
  /** Width of the refracting rim, px. */
  bezel: number;
  /** Slab thickness, px. */
  thickness: number;
  ior: number;
};

/** Params for a box: a thinner slab and a narrower rim when the box is small, as in the reference at 280x80. */
export function glassParams(shape: GlassShape): GlassParams & { radius: number } {
  const w = Math.max(1, Math.round(shape.width));
  const h = Math.max(1, Math.round(shape.height));
  const radius = Math.max(0, Math.floor(Math.min(shape.radius, w / 2, h / 2)));
  const bezel = Math.max(1, Math.min(GLASS_BEZEL_MAX, radius - 1, Math.min(w, h) / 2 - 1));
  const thickness = Math.min(
    GLASS_THICKNESS_MAX,
    Math.max(GLASS_THICKNESS_MIN, Math.min(w, h) * GLASS_THICKNESS_RATIO),
  );
  return { bezel, thickness, ior: GLASS_IOR, radius };
}

/**
 * Sideways shift (px, along the surface normal, positive outward) for each step across the bezel,
 * from the outer edge (index 0) to the inner edge. Rays that would totally reflect shift by 0.
 */
export function refractionProfile({ bezel, thickness, ior }: GlassParams, samples = 128): Float64Array {
  const eta = 1 / ior;
  const profile = new Float64Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = i / samples;
    const y = squircleHeight(x);
    const dx = x < 1 ? 0.0001 : -0.0001;
    const derivative = (squircleHeight(x + dx) - y) / dx;
    const magnitude = Math.sqrt(derivative * derivative + 1);
    // Surface normal (nx, ny) and the ray straight down through the glass.
    const nx = -derivative / magnitude;
    const ny = -1 / magnitude;
    const k = 1 - eta * eta * (1 - ny * ny);
    if (k < 0) continue;
    const root = Math.sqrt(k);
    const refractedX = -(eta * ny + root) * nx;
    const refractedY = eta - (eta * ny + root) * ny;
    profile[i] = refractedX * ((y * bezel + thickness) / refractedY);
  }
  return profile;
}

export function maxShift(profile: Float64Array): number {
  let max = 0;
  for (const value of profile) max = Math.max(max, Math.abs(value));
  return max || 1;
}

type Cell = { dist: number; fromSide: number; cos: number; sin: number; opacity: number };

/** Geometry of one pixel relative to the rounded corners; null outside the rim band. */
function rimCell(x1: number, y1: number, w: number, h: number, r: number, band: number): Cell | null {
  const wB = w - r * 2;
  const hB = h - r * 2;
  const x = x1 < r ? x1 - r : x1 >= w - r ? x1 - r - wB : 0;
  const y = y1 < r ? y1 - r : y1 >= h - r ? y1 - r - hB : 0;
  const dSq = x * x + y * y;
  const outerSq = (r + 1) ** 2;
  const innerSq = Math.max(r - band, 0) ** 2;
  if (dSq > outerSq || dSq < innerSq) return null;
  const dist = Math.sqrt(dSq);
  if (dist === 0) return null;
  // One pixel of antialiasing across the outer edge.
  const opacity = dSq < r * r ? 1 : 1 - (dist - r) / (Math.sqrt(outerSq) - r);
  if (opacity <= 0) return null;
  return { dist, fromSide: r - dist, cos: x / dist, sin: y / dist, opacity };
}

/**
 * Displacement map. `scaleBy` is the shift (px) that 255 means; pass the box's own `maxShift` to
 * normalise it, or a larger box's to stamp a smaller lens into the same filter.
 */
export function buildDisplacementMap(
  shape: GlassShape,
  params: GlassParams,
  profile: Float64Array,
  scaleBy: number,
): Uint8ClampedArray {
  const w = Math.max(1, Math.round(shape.width));
  const h = Math.max(1, Math.round(shape.height));
  const { radius } = glassParams(shape);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 128;
    data[i + 1] = 128;
    data[i + 3] = 255;
  }
  const steps = profile.length;
  for (let y1 = 0; y1 < h; y1++) {
    for (let x1 = 0; x1 < w; x1++) {
      const cell = rimCell(x1, y1, w, h, radius, params.bezel);
      if (!cell) continue;
      const step = Math.min(Math.floor((cell.fromSide / params.bezel) * steps), steps - 1);
      const shift = profile[Math.max(0, step)] || 0;
      const index = (y1 * w + x1) * 4;
      data[index] = Math.floor(128 + ((-cell.cos * shift) / scaleBy) * 127 * cell.opacity + 0.5);
      data[index + 1] = Math.floor(128 + ((-cell.sin * shift) / scaleBy) * 127 * cell.opacity + 0.5);
    }
  }
  return data;
}

/** Specular map: white rim light, strongest where the rim faces the light. Transparent in the middle. */
export function buildSpecularMap(shape: GlassShape, bezel: number): Uint8ClampedArray {
  const w = Math.max(1, Math.round(shape.width));
  const h = Math.max(1, Math.round(shape.height));
  const { radius } = glassParams(shape);
  const data = new Uint8ClampedArray(w * h * 4);
  const lightX = Math.cos(LIGHT_ANGLE);
  const lightY = Math.sin(LIGHT_ANGLE);
  // The reference widens the lit band to 2.5x the refracting bezel.
  const band = bezel * 2.5;
  for (let y1 = 0; y1 < h; y1++) {
    for (let x1 = 0; x1 < w; x1++) {
      const cell = rimCell(x1, y1, w, h, radius, band);
      if (!cell) continue;
      const facing = Math.abs(cell.cos * lightX + -cell.sin * lightY);
      const edge = Math.sqrt(Math.max(0, 1 - (1 - cell.fromSide) ** 2));
      const strength = facing * edge;
      const value = Math.floor(255 * strength);
      const index = (y1 * w + x1) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.floor(value * strength * cell.opacity);
    }
  }
  return data;
}

export type PhysicalLens = {
  displacement: Uint8ClampedArray;
  specular: Uint8ClampedArray;
  /** `scale` for feDisplacementMap: the largest shift in px, times the scale ratio. */
  scale: number;
};

/** A smaller lens (the selected tab) drawn into the same filter as the capsule that holds it. */
export type InnerGlass = GlassShape & { x: number; y: number };

export function buildPhysicalLens(
  shape: GlassShape,
  inner?: InnerGlass,
  scaleRatio: number = GLASS_SCALE_RATIO,
): PhysicalLens {
  const params = glassParams(shape);
  const profile = refractionProfile(params);
  const scale = maxShift(profile);
  const w = Math.max(1, Math.round(shape.width));
  const h = Math.max(1, Math.round(shape.height));
  const displacement = buildDisplacementMap(shape, params, profile, scale);
  const specular = buildSpecularMap(shape, params.bezel);

  if (inner) {
    const iw = Math.max(1, Math.round(inner.width));
    const ih = Math.max(1, Math.round(inner.height));
    const innerParams = glassParams({ ...inner, width: iw, height: ih });
    // Same px-per-step as the outer map, so one `scale` serves both lenses.
    const map = buildDisplacementMap({ ...inner, width: iw, height: ih }, innerParams, refractionProfile(innerParams), scale);
    const r = innerParams.radius;
    const ix = Math.round(inner.x);
    const iy = Math.round(inner.y);
    for (let y = 0; y < ih; y++) {
      const oy = iy + y;
      if (oy < 0 || oy >= h) continue;
      for (let x = 0; x < iw; x++) {
        const ox = ix + x;
        if (ox < 0 || ox >= w) continue;
        const qx = Math.abs(x + 0.5 - iw / 2) - (iw / 2 - r);
        const qy = Math.abs(y + 0.5 - ih / 2) - (ih / 2 - r);
        if (qx > 0 && qy > 0 && Math.hypot(qx, qy) > r) continue;
        const from = (y * iw + x) * 4;
        const to = (oy * w + ox) * 4;
        displacement[to] = map[from];
        displacement[to + 1] = map[from + 1];
      }
    }
  }
  // The maps are normalised by the full shift; the filter's scale decides how much of it is applied.
  return { displacement, specular, scale: scale * scaleRatio };
}
