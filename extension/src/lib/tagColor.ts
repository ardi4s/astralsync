/**
 * The same tag colours as the dashboard (`web/src/lib/tagColor.ts`): one Geist hue per
 * tag name, from the same FNV-1a hash, so a tag looks the same in the popup and the vault.
 */
export const TAG_HUES = ["blue", "purple", "pink", "amber", "green", "teal"] as const;
export type TagHue = (typeof TAG_HUES)[number];

function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function tagHue(name: string): TagHue {
  return TAG_HUES[hashString(name.trim().toLowerCase()) % TAG_HUES.length] as TagHue;
}
