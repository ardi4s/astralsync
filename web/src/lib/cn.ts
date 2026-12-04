import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import tokens from "@astralsync/design-tokens/tokens.json";

/**
 * Geist type roles (`text-label-13`) look like colors to tailwind-merge, which
 * would then drop `text-text-muted` next to them. Registering the roles as font
 * sizes keeps both. Glass materials are fills, so a later `glass-*` replaces an
 * earlier one.
 */
const typeRoles = [
  ...Object.keys(tokens.typography),
  // UI roles whose size depends on the layout (styles/theme/type.css and density.css).
  "title",
  "heading",
  "ui",
  "ui-sm",
  "meta",
  "meta-lg",
];

const twMerge = extendTailwindMerge<"glass">({
  extend: {
    classGroups: {
      "font-size": [{ text: typeRoles }],
      glass: [{ glass: ["card", "thick", "thin", "chrome", "float", "track"] }],
    },
  },
});

/** Joins class names and lets the last conflicting utility win. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
