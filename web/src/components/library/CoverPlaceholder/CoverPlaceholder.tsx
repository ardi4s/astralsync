import { useLayoutEffect, useMemo, useRef } from "react";
import { coverMesh, fitFontSize, isAddressName } from "../../../lib/coverPlaceholder";
import { label, placeholder } from "./CoverPlaceholder.styles";

/**
 * Phone only (the web keeps its quiet icon box). Decorative: the card's title
 * and host already say what the bookmark is, so it is hidden from assistive tech.
 */
export function CoverPlaceholder({ name, shape }: { name: string; shape: "card" | "tile" }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const address = isAddressName(name);
  const mesh = useMemo(() => coverMesh(name), [name]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return undefined;
    let cancelled = false;

    const fit = () => {
      if (cancelled) return;
      const style = getComputedStyle(box);
      const width = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      text.style.fontSize = "100px";
      text.style.fontSize = `${fitFontSize(width, height, text.scrollWidth, address)}px`;
    };

    fit();
    // Column count and rotation change the box, and the heavy weight arrives after the first paint
    // (nothing asks for it until this text is drawn), so measure again when a font finishes loading.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(box);
    const fonts = document.fonts;
    fonts?.addEventListener?.("loadingdone", fit);
    const computed = getComputedStyle(text);
    void fonts?.load?.(`${computed.fontWeight} 100px ${computed.fontFamily}`).then(fit, () => undefined);
    return () => {
      cancelled = true;
      observer?.disconnect();
      fonts?.removeEventListener?.("loadingdone", fit);
    };
  }, [name, address]);

  return (
    <div
      ref={boxRef}
      className={placeholder({ shape })}
      style={{ background: mesh.background, color: mesh.color }}
      data-cover-placeholder={mesh.palette}
      aria-hidden="true"
    >
      <span ref={textRef} className={label({ address })}>
        {name}
      </span>
    </div>
  );
}
