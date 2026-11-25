import { useEffect, useRef } from "react";
import { buildPhysicalLens, GLASS_BLUR, SPECULAR_OPACITY, SPECULAR_SATURATION } from "../../../lib/liquidGlass";
import { buildComposedLensMap, type InnerLens } from "../../../lib/liquidGlassMap";
import { REFRACTION_CLASS, supportsRefraction } from "../../../lib/glassRefraction";
import { glassDefs } from "./GlassFilterDefs.styles";

/** Floating glass chrome that bends what is under its rim. */
const TARGETS = [
  '[data-glass="capsule"]',
  '[data-glass="search"]',
  '[data-glass="nav-side"]:not(:empty)',
  '[data-glass="toolbar"]',
  '[data-glass="menu"]',
].join(",");
/**
 * The floating chrome that is clear glass: refracted through the physical lens (liquidGlass.ts,
 * with a specular rim and no blur). The toolbar and menus hold text to read, so they keep the
 * gentler lens below.
 */
const CLEAR_CHROME = new Set(["capsule", "search", "nav-side"]);
const SVG_NS = "http://www.w3.org/2000/svg";
/** Largest sideways shift at the rim, in px. */
const MAX_SHIFT = 16;

type Entry = { id: string; key: string };

function toDataUrl(canvas: HTMLCanvasElement, data: Uint8ClampedArray, width: number, height: number): string | null {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(width, height);
  image.data.set(data);
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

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
      // Layout size, not the painted box: the tab bar scales while it minimises.
      const width = (element as HTMLElement).offsetWidth;
      const height = (element as HTMLElement).offsetHeight;
      if (width < 2 || height < 2) return;

      const style = getComputedStyle(element);
      const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, width / 2, height / 2);
      // A narrow rim, like iOS: the middle stays clear and only the edge bends.
      const bezel = Math.min(Math.max(radius, 8) * 0.4, 12);
      const inner = selectionLens(element);
      const key = [element.getAttribute("data-glass"), width, height, radius, inner?.x, inner?.y, inner?.width, inner?.height].join(",");
      const previous = entries.get(element);
      if (previous?.key === key) return;

      const clear = CLEAR_CHROME.has(element.getAttribute("data-glass") ?? "");
      let markup: string;
      if (clear) {
        const lens = buildPhysicalLens(
          { width, height, radius: parseFloat(style.borderTopLeftRadius) || 0 },
          inner && { x: inner.x, y: inner.y, width: inner.width, height: inner.height, radius: inner.radius },
        );
        const displacement = toDataUrl(canvas, lens.displacement, width, height);
        const specular = toDataUrl(canvas, lens.specular, width, height);
        if (!displacement || !specular) return;
        const box = `x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none"`;
        // Blur a little, refract the backdrop, push the rim's colour up, and lay the specular highlight on top.
        markup =
          `<feGaussianBlur in="SourceGraphic" stdDeviation="${GLASS_BLUR}" result="blurred_source"/>` +
          `<feImage href="${displacement}" ${box} result="disp_map"/>` +
          `<feDisplacementMap in="blurred_source" in2="disp_map" scale="${lens.scale}" xChannelSelector="R" yChannelSelector="G" result="displaced"/>` +
          `<feColorMatrix in="displaced" type="saturate" values="${SPECULAR_SATURATION}" result="displaced_sat"/>` +
          `<feImage href="${specular}" ${box} result="spec_layer"/>` +
          `<feComposite in="displaced_sat" in2="spec_layer" operator="in" result="spec_masked"/>` +
          `<feComponentTransfer in="spec_layer" result="spec_faded"><feFuncA type="linear" slope="${SPECULAR_OPACITY}"/></feComponentTransfer>` +
          `<feBlend in="spec_masked" in2="displaced" mode="normal" result="with_sat"/>` +
          `<feBlend in="spec_faded" in2="with_sat" mode="normal"/>`;
      } else {
        const href = toDataUrl(canvas, buildComposedLensMap({ width, height, radius, bezel }, inner), width, height);
        if (!href) return;
        markup =
          `<feImage href="${href}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" result="lens"/>` +
          `<feDisplacementMap in="SourceGraphic" in2="lens" scale="${MAX_SHIFT * 2}" xChannelSelector="R" yChannelSelector="G"/>`;
      }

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
      filter.innerHTML = markup;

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
