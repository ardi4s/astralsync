/**
 * The cover placeholder of a bookmark without an image (phone only): the site
 * name over a mesh of five colour blobs. Which palette, and where the blobs sit,
 * come from the name, so a site looks the same on every device and every visit.
 * The colours are the `--geist-cover-*` tokens (tokens.json); every stop of a
 * palette keeps at least 3:1 against its text colour (`coverPlaceholder.test.ts`).
 */
export const COVER_PALETTES = ["blue", "sunset", "green", "violet", "coral"] as const;
export type CoverPalette = (typeof COVER_PALETTES)[number];

/** FNV-1a, 32 bit. Small, stable and well spread for short strings. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** An IPv4 or IPv6 address as the server returns it for a bookmark on a bare address. */
export function isAddressName(name: string): boolean {
  return /^[\d.]+$/.test(name) || name.includes(":");
}

/** The text on the placeholder: the server's site name, else the host, else a dash. */
export function coverLabel(siteName: string | undefined, url: string): string {
  const name = siteName?.trim();
  if (name) return name;
  try {
    return new URL(url).hostname.replace(/^www\./, "") || "–";
  } catch {
    return "–";
  }
}

export type CoverMesh = {
  palette: CoverPalette;
  /** CSS `background`: four radial blobs over the base colour. */
  background: string;
  /** CSS `color` for the text on top. */
  color: string;
};

// Where each blob sits before the name moves it a little (percent of the box).
const ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [12, 18],
  [88, 12],
  [78, 92],
  [8, 88],
];

export function coverMesh(name: string): CoverMesh {
  const hash = hashString(name.toLowerCase());
  const palette = COVER_PALETTES[hash % COVER_PALETTES.length] as CoverPalette;
  const blobs = ANCHORS.map(([x, y], index) => {
    const px = (x + ((hash >>> (index * 3)) % 18)) % 100;
    const py = (y + ((hash >>> (index * 2 + 1)) % 16)) % 100;
    return `radial-gradient(at ${px}% ${py}%, var(--geist-cover-${palette}-${index + 1}) 0px, transparent 58%)`;
  });
  return {
    palette,
    background: `${blobs.join(", ")}, var(--geist-cover-${palette}-base)`,
    color: `var(--geist-cover-${palette}-fg)`,
  };
}

/** Largest size an address may take: it is a line of small print, not a headline. */
const ADDRESS_MAX_PX = 22;
const MIN_PX = 10;

/**
 * The font size that makes a name fill the width of its box.
 * `widthAt100` is the measured width of the text at 100px. The height limit keeps
 * a short name ("Vtms") from outgrowing a short box.
 */
export function fitFontSize(contentWidth: number, contentHeight: number, widthAt100: number, address: boolean): number {
  if (!(widthAt100 > 0) || !(contentWidth > 0)) return MIN_PX;
  const byWidth = (100 * contentWidth) / widthAt100;
  const byHeight = contentHeight * 0.8;
  const cap = address ? ADDRESS_MAX_PX : Number.POSITIVE_INFINITY;
  return Math.max(MIN_PX, Math.min(byWidth, byHeight, cap));
}
