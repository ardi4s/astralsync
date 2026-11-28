import { hashString } from "./coverPlaceholder";

/**
 * Every tag gets one of the Geist hues, picked from its name, so the same tag has the
 * same colour on every screen, device and visit. Red is left out (it means delete) and
 * so is gray (that is an untagged neutral badge). The fills are the soft 200 step and
 * the ink the 900 step (`--color-tag-*` in styles/theme/colors.css), at least 4.5:1 in
 * both themes (`tagColor.test.ts`).
 */
export const TAG_HUES = ["blue", "purple", "pink", "amber", "green", "teal"] as const;
export type TagHue = (typeof TAG_HUES)[number];

export function tagHue(name: string): TagHue {
  return TAG_HUES[hashString(name.trim().toLowerCase()) % TAG_HUES.length] as TagHue;
}
