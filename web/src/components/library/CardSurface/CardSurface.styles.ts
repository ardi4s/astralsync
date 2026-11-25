import { cva } from "class-variance-authority";

/**
 * The phone's bookmark card, in two layers (the web keeps its bordered box and ignores both):
 *
 * - the FRAME is the card element itself (`cardFrame`): the squircle outline and the soft iOS
 *   elevation (`shadow-card`). Chromium draws the squircle (`corner-squircle-native`); WebKit keeps a
 *   plain radius here, which sits entirely under the surface;
 * - the SURFACE (`CardSurface`, a div inside it) holds the fill, the 1px top light (`shadow-card-rim`),
 *   `overflow-hidden`, and the squircle as `corner-squircle`, which in WebKit is a mask. A mask clips
 *   outer shadows, so the shadow lives on the frame and never on the same element as the mask.
 *
 * The cover is flush with the surface's top, left and right edges, so only its top corners are round
 * (they are the card's corners); its bottom edge is straight. The title and host sit below it on the
 * card fill. The fill (`bg-card`) is barely off the page colour: the shadow, not the fill, lifts the card.
 */
export const cardFrame = "pwa:rounded-cover pwa:corner-squircle-native pwa:shadow-card";

export const cardSurface = cva([
  "web:contents",
  "pwa:relative pwa:flex pwa:min-w-0 pwa:flex-1 pwa:flex-col pwa:overflow-hidden pwa:rounded-cover pwa:corner-squircle pwa:bg-card pwa:shadow-card-rim",
]);
