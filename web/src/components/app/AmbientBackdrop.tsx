import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { getBookmarks } from "../../lib/api";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../../lib/useMediaQuery";

/** Covers used for the backdrop, newest first. */
const MAX_COVERS = 4;
/** Tiny working canvas. The result is scaled up and blurred in CSS. */
const CANVAS_WIDTH = 32;
const CANVAS_HEIGHT = 64;
/** Time for the old layer to finish fading under the new one. */
const CROSSFADE_MS = 800;

type Layer = { key: string; src: string };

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
async function composeCovers(urls: string[]): Promise<string | null> {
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
    return canvas.toDataURL("image/jpeg", 0.8);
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
      const src = urls.length > 0 ? await composeCovers(urls) : null;
      if (cancelled) return;
      setLayers((current) => {
        const top = current[current.length - 1];
        if (!src) return top ? [] : current;
        if (top?.key === coverKey) return current;
        return [...current.slice(-1), { key: coverKey, src }];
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

  if (!mobile) return null;

  return (
    <div className="as-ambient" aria-hidden="true">
      {layers.map((layer) => (
        <div
          key={layer.key}
          className="as-ambient__layer"
          style={{ backgroundImage: `url(${layer.src})` }}
        />
      ))}
    </div>
  );
}
