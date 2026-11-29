import { animate } from "motion/react";
import { EASE_OUT, MOTION } from "./motion";

/**
 * Boot shell to app: `index.html` paints a skeleton of the app inside `#root` before the
 * bundle loads, and React replaces it. `holdBootShell` lifts that skeleton into a fixed,
 * inert layer before React renders, so the app mounts underneath; `releaseBootShell`
 * then fades the layer out (200 ms) and removes it. The app is clickable the whole time
 * (the layer takes no pointer events), and reduced motion removes it at once.
 */
let layer: HTMLElement | null = null;

export function holdBootShell(root: HTMLElement): void {
  const boot = root.querySelector<HTMLElement>(".boot");
  if (!boot || !document.documentElement.hasAttribute("data-boot")) return;
  const copy = boot.cloneNode(true) as HTMLElement;
  copy.setAttribute("inert", "");
  copy.style.cssText = "position:fixed;inset:0;z-index:var(--z-toast, 1000);pointer-events:none;overflow:hidden";
  document.body.append(copy);
  layer = copy;
}

export function releaseBootShell(): void {
  const copy = layer;
  layer = null;
  if (!copy) return;
  const done = () => copy.remove();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    done();
    return;
  }
  // Two frames: the app has committed and painted once under the layer.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      animate(copy, { opacity: [1, 0] }, { duration: MOTION.fast, ease: EASE_OUT }).then(done, done);
    }),
  );
}
