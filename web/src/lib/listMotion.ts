import { animate, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { EASE_OUT, MOTION, PLAYED, WEB_SHIFT } from "./motion";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "./useMediaQuery";

/**
 * List motion for Library, History and Open tabs: when the ids in a list change (a filter,
 * a sort, a delete, new data), rows that stay glide to their new place (FLIP, `transform`
 * only), rows that arrive fade and rise in, and rows that leave fade out where they were.
 * First mounts are not handled here (rowAppear.ts does those), and a list that did not
 * change its ids does no work at all.
 *
 * Bounded on purpose, so a 688-row history stays fast: only rows near the viewport are
 * measured or animated, and each kind is capped (`LIMITS`).
 *
 * Markup: every row carries `data-flip="<id>"`. The hook watches the container (it may be
 * a `display: contents` wrapper around several lists).
 */
export const FLIP_SELECTOR = "[data-flip]";
/** Rows further than this (px) outside the viewport are neither measured nor animated. */
export const NEAR_PX = 240;
export const LIMITS = { enter: 12, exit: 8, move: 60 } as const;

export type Box = { top: number; left: number; width: number; height: number };
export type Plan = { enter: string[]; exit: string[]; move: { id: string; dx: number; dy: number }[] };

export function isNear(box: Box, viewportHeight: number, margin = NEAR_PX): boolean {
  return box.top + box.height >= -margin && box.top <= viewportHeight + margin;
}

export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** What moves, arrives and leaves between two measurements. Pure. */
export function planListMotion(
  before: ReadonlyMap<string, Box>,
  after: ReadonlyMap<string, Box>,
  viewportHeight: number,
): Plan {
  const plan: Plan = { enter: [], exit: [], move: [] };
  for (const [id, box] of after) {
    const old = before.get(id);
    if (!old) {
      if (isNear(box, viewportHeight) && plan.enter.length < LIMITS.enter) plan.enter.push(id);
      continue;
    }
    const dx = old.left - box.left;
    const dy = old.top - box.top;
    if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && plan.move.length < LIMITS.move) {
      if (isNear(box, viewportHeight) || isNear(old, viewportHeight)) plan.move.push({ id, dx, dy });
    }
  }
  for (const [id, box] of before) {
    if (!after.has(id) && isNear(box, viewportHeight) && plan.exit.length < LIMITS.exit) plan.exit.push(id);
  }
  return plan;
}

type Snapshot = { boxes: Map<string, Box>; nodes: Map<string, HTMLElement> };

function measure(container: HTMLElement): Snapshot {
  const boxes = new Map<string, Box>();
  const nodes = new Map<string, HTMLElement>();
  const height = window.innerHeight;
  for (const element of container.querySelectorAll<HTMLElement>(FLIP_SELECTOR)) {
    const id = element.dataset.flip;
    if (!id) continue;
    const rect = element.getBoundingClientRect();
    const box = { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
    if (!isNear(box, height)) continue;
    boxes.set(id, box);
    nodes.set(id, element);
  }
  return { boxes, nodes };
}

function clearInline(element: HTMLElement) {
  // `motion` writes its end frame after the promise settles: clear a frame later.
  requestAnimationFrame(() => {
    element.style.removeProperty("transform");
    element.style.removeProperty("opacity");
  });
}

function run(
  container: HTMLElement,
  before: Snapshot,
  phone: boolean,
): void {
  const after = measure(container);
  const plan = planListMotion(before.boxes, after.boxes, window.innerHeight);
  const glide = phone ? PLAYED.snappy380 : { duration: MOTION.base, ease: EASE_OUT };
  const rise = phone ? 8 : WEB_SHIFT;

  for (const { id, dx, dy } of plan.move) {
    const element = after.nodes.get(id);
    if (!element) continue;
    const controls = animate(element, { transform: [`translate(${dx}px, ${dy}px)`, "translate(0px, 0px)"] }, glide);
    controls.then(() => clearInline(element), () => clearInline(element));
  }
  for (const id of plan.enter) {
    const element = after.nodes.get(id);
    if (!element) continue;
    const controls = animate(
      element,
      { opacity: [0, 1], transform: [`translateY(${rise}px)`, "none"] },
      { duration: MOTION.fast, ease: EASE_OUT },
    );
    controls.then(() => clearInline(element), () => clearInline(element));
  }
  if (plan.exit.length === 0) return;

  // Leavers: React already removed them, so each old node is shown again as a fixed,
  // inert copy at its old place, outside the list, and fades away. It never takes a click.
  const overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.listExit = "";
  overlay.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:var(--z-sticky,1);overflow:hidden";
  document.body.append(overlay);
  const animations: Promise<unknown>[] = [];
  for (const id of plan.exit) {
    const node = before.nodes.get(id);
    const box = before.boxes.get(id);
    if (!node || !box) continue;
    const ghost = node.cloneNode(true) as HTMLElement;
    ghost.removeAttribute("data-flip");
    ghost.removeAttribute("data-appear");
    ghost.removeAttribute("data-vt");
    ghost.setAttribute("inert", "");
    for (const inner of ghost.querySelectorAll<HTMLElement>("[data-vt]")) inner.style.removeProperty("view-transition-name");
    ghost.style.cssText = `position:absolute;margin:0;top:${box.top}px;left:${box.left}px;width:${box.width}px;height:${box.height}px;pointer-events:none`;
    overlay.append(ghost);
    animations.push(
      animate(
        ghost,
        phone ? { opacity: [1, 0], transform: ["scale(1)", "scale(0.94)"] } : { opacity: [1, 0], transform: ["none", `translateY(-${WEB_SHIFT / 2}px)`] },
        { duration: MOTION.fast, ease: EASE_OUT },
      ).then(
        () => undefined,
        () => undefined,
      ),
    );
  }
  void Promise.all(animations).then(() => overlay.remove());
}

/**
 * Call in the component that renders the rows, with their ids in display order.
 * `ref` is the element (or `display: contents` wrapper) that contains the `data-flip` rows.
 */
export function useListMotion(ref: RefObject<HTMLElement | null>, ids: readonly string[]): void {
  const reduced = useReducedMotion();
  const phone = useMediaQuery(MOBILE_SHELL_QUERY);
  const committed = useRef<readonly string[]>(ids);
  const pending = useRef<Snapshot | null>(null);

  // Render phase: the DOM still shows the previous list, so this is the moment to measure it.
  if (!reduced && ref.current && committed.current.length > 0 && !sameIds(committed.current, ids)) {
    if (!pending.current) pending.current = measure(ref.current);
  }

  useLayoutEffect(() => {
    const before = pending.current;
    pending.current = null;
    committed.current = ids;
    const container = ref.current;
    if (!before || !container || reduced) return;
    run(container, before, phone);
  });
}
