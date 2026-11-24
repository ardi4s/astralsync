import { useEffect, useRef } from "react";
import { buildComposedLensMap, type InnerLens } from "../../../lib/liquidGlassMap";
import { REFRACTION_CLASS, supportsRefraction } from "../../../lib/glassRefraction";
import { glassDefs } from "./GlassFilterDefs.styles";

/** Floating glass chrome that bends what is under its rim. */
const TARGETS = [
  '[data-glass="capsule"]',
  '[data-glass="search"]',
  '[data-glass="nav-side"]:not(:empty)',
  '[data-glass="toolbar"]',
].join(",");
const SVG_NS = "http://www.w3.org/2000/svg";
/** Largest sideways shift at the rim, in px. */
const MAX_SHIFT = 16;

type Entry = { id: string; key: string };

/**
 * The selected tab inside a tab-bar capsule, as a lens in the capsule's own map.
 * The pill itself has no backdrop-filter: one backdrop-filtered element cannot
 * see another, so a separate pill lens would hide the icons or vanish.
 */
function selectionLens(element: Element): InnerLens | undefined {
  if (element.getAttribute("data-glass") !== "capsule") return undefined;
  const item = element.querySelector<HTMLElement>('[data-tab-item][aria-current="page"]');
  if (!item) return undefined;
  const width = item.offsetWidth;
  const height = item.offsetHeight;
  const radius = Math.min(width, height) / 2;
  return { x: item.offsetLeft, y: item.offsetTop, width, height, radius, bezel: Math.min(radius * 0.4, 10) };
}

/**
 * Chromium only. Each glass capsule gets its own SVG filter whose displacement map
 * is a lens drawn for that element's size and corner radius (see liquidGlassMap).
 * The element is marked `data-refract` and given `--as-refract-filter: url(#id)`;
 * pwa/refraction.css turns that into a nearly clear fill plus `backdrop-filter`. Elsewhere
 * (WebKit, Gecko, reduced transparency, glass-lite) nothing is marked and the plain
 * blur from the glass utilities stays. No dependencies.
 */
export function GlassFilterDefs() {
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const defs = svg.current?.querySelector("defs");
    if (!defs || !supportsRefraction()) return;

    const root = document.documentElement;
    root.classList.add(REFRACTION_CLASS);

    const entries = new Map<Element, Entry>();
    const canvas = document.createElement("canvas");
    let counter = 0;
    let frame = 0;

    const resizer = new ResizeObserver(() => schedule());

    function render(element: Element) {
      const box = element.getBoundingClientRect();
      const width = Math.round(box.width);
      const height = Math.round(box.height);
      if (width < 2 || height < 2) return;

      const style = getComputedStyle(element);
      const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, width / 2, height / 2);
      // A narrow rim, like iOS: the middle stays clear and only the edge bends.
      const bezel = Math.min(Math.max(radius, 8) * 0.4, 12);
      const inner = selectionLens(element);
      const key = [width, height, radius, inner?.x, inner?.y, inner?.width, inner?.height].join(",");
      const previous = entries.get(element);
      if (previous?.key === key) return;

      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return;
      const image = context.createImageData(width, height);
      image.data.set(buildComposedLensMap({ width, height, radius, bezel }, inner));
      context.putImageData(image, 0, 0);
      const href = canvas.toDataURL("image/png");

      const id = previous?.id ?? `as-lens-${++counter}`;
      let filter = defs!.querySelector<SVGFilterElement>(`#${id}`);
      if (!filter) {
        filter = document.createElementNS(SVG_NS, "filter");
        filter.id = id;
        defs!.appendChild(filter);
      }
      filter.setAttribute("filterUnits", "userSpaceOnUse");
      filter.setAttribute("primitiveUnits", "userSpaceOnUse");
      filter.setAttribute("x", "0");
      filter.setAttribute("y", "0");
      filter.setAttribute("width", String(width));
      filter.setAttribute("height", String(height));
      filter.setAttribute("color-interpolation-filters", "sRGB");
      filter.innerHTML =
        `<feImage href="${href}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" result="lens"/>` +
        `<feDisplacementMap in="SourceGraphic" in2="lens" scale="${MAX_SHIFT * 2}" xChannelSelector="R" yChannelSelector="G"/>`;

      entries.set(element, { id, key });
      (element as HTMLElement).style.setProperty("--as-refract-filter", `url(#${id})`);
      element.setAttribute("data-refract", "");
    }

    function scan() {
      frame = 0;
      for (const [element, entry] of entries) {
        if (!element.isConnected) {
          defs!.querySelector(`#${entry.id}`)?.remove();
          resizer.unobserve(element);
          entries.delete(element);
        }
      }
      document.querySelectorAll(TARGETS).forEach((element) => {
        if (!entries.has(element)) resizer.observe(element);
        render(element);
      });
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(scan);
    }

    // New capsules mount on navigation; the selection moves when aria-current does.
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-current"],
    });
    scan();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      mutations.disconnect();
      resizer.disconnect();
      for (const element of entries.keys()) {
        element.removeAttribute("data-refract");
        (element as HTMLElement).style.removeProperty("--as-refract-filter");
      }
      defs.replaceChildren();
      root.classList.remove(REFRACTION_CLASS);
    };
  }, []);

  return (
    <svg
      ref={svg}
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      className={glassDefs()}
    >
      <defs />
    </svg>
  );
}
