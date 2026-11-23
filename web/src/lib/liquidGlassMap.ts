/**
 * Displacement map for one glass element, shaped like a convex lens.
 *
 * Pixels deeper than `bezel` from the edge are neutral (no shift). Inside the
 * bezel each pixel is shifted toward the middle of the element, by an amount that
 * grows toward the rim, so content under the edge appears bent and stretched the
 * way it does on iOS 26 glass. Encoded for feDisplacementMap: R is x, G is y,
 * 128 means no shift, and the full range is +-1 times the filter's `scale / 2`.
 */
export type LensOptions = {
  width: number;
  height: number;
  /** Corner radius in px. Clamped to half the shorter side (a pill). */
  radius: number;
  /** Width of the refracting rim in px. Clamped to the corner radius. */
  bezel: number;
};

/** 0 at the inner edge of the bezel, 1 at the rim. Steep near the rim like a lens. */
export function lensProfile(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.sqrt(1 - clamped * clamped);
}

export function buildLensMap({ width, height, radius, bezel }: LensOptions): Uint8ClampedArray {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const depth = Math.max(1, Math.min(bezel, r || bezel, w / 2, h / 2));
  const data = new Uint8ClampedArray(w * h * 4);
  const halfW = w / 2;
  const halfH = h / 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - halfW;
      const py = y + 0.5 - halfH;
      // Signed distance to the rounded rectangle (negative inside) and its gradient.
      const qx = Math.abs(px) - (halfW - r);
      const qy = Math.abs(py) - (halfH - r);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const outer = Math.hypot(ox, oy);
      const sdf = outer + Math.min(Math.max(qx, qy), 0) - r;
      const fromEdge = -sdf;

      let nx = 0;
      let ny = 0;
      if (outer > 0) {
        nx = (ox / outer) * Math.sign(px);
        ny = (oy / outer) * Math.sign(py);
      } else if (qx > qy) {
        nx = Math.sign(px);
      } else {
        ny = Math.sign(py);
      }

      const strength = fromEdge >= depth ? 0 : lensProfile(1 - Math.max(fromEdge, 0) / depth);
      // Sample from the inside: opposite the outward normal.
      const dx = -nx * strength;
      const dy = -ny * strength;

      const i = (y * w + x) * 4;
      data[i] = Math.round(127.5 + dx * 127.5);
      data[i + 1] = Math.round(127.5 + dy * 127.5);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  return data;
}

/** A second, smaller lens drawn inside the first, e.g. the selected tab. */
export type InnerLens = LensOptions & { x: number; y: number };

/**
 * The outer lens with an inner lens stamped on top at (x, y). Inside the inner
 * rounded rectangle its own shift wins; elsewhere the outer map is kept. One
 * filter can then bend both the capsule rim and the selection rim, which matters
 * because a backdrop-filter cannot see another backdrop-filtered element.
 */
export function buildComposedLensMap(outer: LensOptions, inner?: InnerLens): Uint8ClampedArray {
  const data = buildLensMap(outer);
  if (!inner) return data;
  const w = Math.max(1, Math.round(outer.width));
  const h = Math.max(1, Math.round(outer.height));
  const iw = Math.max(1, Math.round(inner.width));
  const ih = Math.max(1, Math.round(inner.height));
  const ix = Math.round(inner.x);
  const iy = Math.round(inner.y);
  const map = buildLensMap({ ...inner, width: iw, height: ih });
  const r = Math.max(0, Math.min(inner.radius, iw / 2, ih / 2));

  for (let y = 0; y < ih; y++) {
    const oy = iy + y;
    if (oy < 0 || oy >= h) continue;
    for (let x = 0; x < iw; x++) {
      const ox = ix + x;
      if (ox < 0 || ox >= w) continue;
      // Skip the corners outside the inner rounded rectangle.
      const qx = Math.abs(x + 0.5 - iw / 2) - (iw / 2 - r);
      const qy = Math.abs(y + 0.5 - ih / 2) - (ih / 2 - r);
      if (qx > 0 && qy > 0 && Math.hypot(qx, qy) > r) continue;
      const from = (y * iw + x) * 4;
      const to = (oy * w + ox) * 4;
      data[to] = map[from];
      data[to + 1] = map[from + 1];
    }
  }
  return data;
}
