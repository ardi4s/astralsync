import { cva } from "class-variance-authority";

/**
 * Lens targets are found by `data-glass` (`capsule`, `search`, `nav-side`,
 * `toolbar`); the selected tab by `data-tab-item`. Their liquid-glass rules are
 * in styles/pwa/refraction.css.
 */
export const glassDefs = cva("pointer-events-none absolute");
