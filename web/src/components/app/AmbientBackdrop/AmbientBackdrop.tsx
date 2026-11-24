import { useQuery } from "@tanstack/react-query";
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getBookmarks } from "../../../lib/api";
import { useTheme } from "../../../lib/auth";
import { holdEndFrame } from "../../../lib/holdEndFrame";
import { EASE_OUT } from "../../../lib/motion";
import { averageRgb, blend, parseHex, saturate, setStatusBarColor, toHex, type Rgb } from "../../../lib/statusBar";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../../../lib/useMediaQuery";
import { ambient, ambientLayer } from "./AmbientBackdrop.styles";

/** Covers used for the backdrop, newest first. */
const MAX_COVERS = 4;
/** Tiny working canvas. The result is scaled up and blurred in CSS. */
const CANVAS_WIDTH = 32;
const CANVAS_HEIGHT = 64;
/** Time for the old layer to finish fading under the new one. */
const CROSSFADE_MS = 800;
/** How long a new cover layer takes to fade in, in seconds. */
const FADE_IN = 0.7;

/** Must match the `saturate()` of `ambientLayer` in AmbientBackdrop.styles.ts. */
const BACKDROP_SATURATION = 1.5;
/** Rows at the top of the canvas that sit under the status bar. */
const TOP_ROWS = 6;

type Layer = { key: string; src: string; top: Rgb };
type Composed = { src: string; top: Rgb };

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** Draws `image` into the rectangle like CSS `object-fit: cover`. */
function drawCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  context.drawImage(
    image,
    (sourceWidth - cropWidth) / 2,
    (sourceHeight - cropHeight) / 2,
    cropWidth,
    cropHeight,
    x,
    y,
    width,
    height,
  );
}

/** One to three covers become columns, four become a 2x2 grid. */
async function composeCovers(urls: string[]): Promise<Composed | null> {
  const images = (await Promise.all(urls.map(loadImage))).filter(
    (image): image is HTMLImageElement => image !== null,
  );
  if (images.length === 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) return null;
  if (images.length === 4) {
    const cellWidth = CANVAS_WIDTH / 2;
    const cellHeight = CANVAS_HEIGHT / 2;
    images.forEach((image, index) => {
      drawCover(context, image, (index % 2) * cellWidth, Math.floor(index / 2) * cellHeight, cellWidth, cellHeight);
    });
  } else {
    const cellWidth = CANVAS_WIDTH / images.length;
    images.forEach((image, index) => {
      drawCover(context, image, index * cellWidth, 0, cellWidth, CANVAS_HEIGHT);
    });
  }
  try {
    const top = averageRgb(context.getImageData(0, 0, CANVAS_WIDTH, TOP_ROWS).data);
    return { src: canvas.toDataURL("image/jpeg", 0.8), top };
  } catch {
    // A tainted canvas (cross-origin cover) cannot be read back.
    return null;
  }
}

/**
 * Blurred backdrop built from the covers of the newest bookmarks, shown behind
 * the glass UI on the mobile shell. Covers are same-origin
 * (/api/bookmarks/{id}/cover). Without covers it falls back to a soft neutral
 * gradient. Renders nothing on desktop.
 */
export function AmbientBackdrop() {
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);

  const covers = useQuery({
    queryKey: ["bookmarks", "ambient"],
    queryFn: () => getBookmarks({}),
    enabled: mobile,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
    refetchOnMount: false,
    select: (data) =>
      data.bookmarks
        .filter((bookmark) => bookmark.coverUrl)
        .slice(0, MAX_COVERS)
        .map((bookmark) => bookmark.coverUrl),
  });

  const coverKey = (covers.data ?? []).join("|");
  const [layers, setLayers] = useState<Layer[]>([]);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!mobile) return;
    let cancelled = false;
    const urls = coverKey ? coverKey.split("|") : [];

    void (async () => {
      const composed = urls.length > 0 ? await composeCovers(urls) : null;
      if (cancelled) return;
      setLayers((current) => {
        const top = current[current.length - 1];
        if (!composed) return top ? [] : current;
        if (top?.key === coverKey) return current;
        return [...current.slice(-1), { key: coverKey, ...composed }];
      });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setLayers((current) => current.slice(-1));
      }, CROSSFADE_MS);
    })();

    return () => {
      cancelled = true;
    };
  }, [mobile, coverKey]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // The status bar takes the colour of the backdrop's top edge, scrim included,
  // so the installed app reads as edge to edge. ThemeProvider sets the plain
  // background colour first; this runs a frame later and wins.
  const { resolved } = useTheme();
  const topColor = layers[layers.length - 1]?.top;
  const topKey = topColor?.join(",");
  useEffect(() => {
    if (!mobile) return;
    const frame = window.requestAnimationFrame(() => {
      const styles = getComputedStyle(document.documentElement);
      const scrim = parseHex(styles.getPropertyValue("--geist-ios-backdrop-scrim"));
      // No covers: the backdrop is the fallback gradient, starting at its top colour.
      const fallback = parseHex(styles.getPropertyValue("--geist-ios-backdrop-fallback-top"))?.rgb;
      const base = topColor ? saturate(topColor, BACKDROP_SATURATION) : fallback;
      if (!base || !scrim) {
        setStatusBarColor(styles.getPropertyValue("--color-bg").trim());
        return;
      }
      setStatusBarColor(toHex(blend(base, scrim.rgb, scrim.alpha)));
    });
    return () => window.cancelAnimationFrame(frame);
    // topKey stands in for topColor, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobile, resolved, topKey]);

  if (!mobile) return null;

  return (
    <div className={ambient()} aria-hidden="true">
      {layers.map((layer) => (
        <AmbientLayer key={layer.key} src={layer.src} />
      ))}
    </div>
  );
}

/**
 * One cover layer. It fades in over the previous one (700 ms ease-out; 1 ms
 * under reduced motion), then holds its end frame like the CSS fill did.
 */
function AmbientLayer({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const controls = animate(
      element,
      { opacity: [0, 1] },
      { duration: reduced ? 0.001 : FADE_IN, ease: EASE_OUT },
    );
    controls.then(() => holdEndFrame(element, { opacity: 0 }));
    return () => controls.stop();
    // Plays once, when the layer arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={ref} className={ambientLayer()} style={{ backgroundImage: `url(${src})` }} />;
}
