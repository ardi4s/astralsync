/**
 * The toast that shows the result of a save inside the page.
 *
 * `renderToast` is serialized by `scripting.executeScript`, so it must not use
 * anything from outside its own body: no imports, no helpers, no closures. It
 * only writes one element into the page. It reads nothing from the page.
 */

export type ToastKind = "saved" | "exists" | "failed";

export type ToastPayload = {
  kind: ToastKind;
  /** One word or two: "Saved", "Already saved", "Failed". */
  title: string;
  /** One short line. Never contains a URL or a title. */
  detail: string;
};

export function renderToast(payload: ToastPayload, css: string): void {
  const HOST_ID = "astralsync-toast-host";
  const previous = document.getElementById(HOST_ID);
  if (previous) previous.remove();

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText =
    "all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647;pointer-events:auto;";
  const shadow = host.attachShadow({ mode: "open" });

  // A constructed stylesheet is not blocked by a page's style-src policy.
  if (typeof CSSStyleSheet !== "undefined" && "adoptedStyleSheets" in shadow) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    (shadow as ShadowRoot & { adoptedStyleSheets: CSSStyleSheet[] }).adoptedStyleSheets = [sheet];
  } else {
    const style = document.createElement("style");
    style.textContent = css;
    shadow.appendChild(style);
  }

  const card = document.createElement("div");
  card.className = "toast";
  card.setAttribute("data-kind", payload.kind);
  card.setAttribute("role", payload.kind === "failed" ? "alert" : "status");

  const dot = document.createElement("span");
  dot.className = "dot";
  dot.setAttribute("aria-hidden", "true");

  const text = document.createElement("div");
  text.className = "text";
  const title = document.createElement("span");
  title.className = "title";
  title.textContent = payload.title;
  const detail = document.createElement("span");
  detail.className = "detail";
  detail.textContent = payload.detail;
  text.appendChild(title);
  text.appendChild(detail);

  const close = document.createElement("button");
  close.className = "close";
  close.type = "button";
  close.setAttribute("aria-label", "Dismiss");
  close.textContent = "\u00d7";

  card.appendChild(dot);
  card.appendChild(text);
  card.appendChild(close);
  shadow.appendChild(card);
  document.documentElement.appendChild(host);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const easing = "cubic-bezier(0.2, 0.8, 0.2, 1)";
  let closing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const enter = reduced
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [
        { opacity: 0, transform: "translateY(8px) scale(0.98)" },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ];
  card.animate(enter, { duration: 180, easing, fill: "backwards" });

  function dismiss(): void {
    if (closing) return;
    closing = true;
    if (timer) clearTimeout(timer);
    const leave = reduced
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
          { opacity: 1, transform: "translateY(0)" },
          { opacity: 0, transform: "translateY(8px)" },
        ];
    const animation = card.animate(leave, { duration: 140, easing, fill: "forwards" });
    animation.onfinish = function () {
      host.remove();
    };
  }

  function arm(): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(dismiss, payload.kind === "failed" ? 7000 : 3500);
  }

  close.addEventListener("click", dismiss);
  card.addEventListener("mouseenter", function () {
    if (timer) clearTimeout(timer);
  });
  card.addEventListener("mouseleave", arm);
  arm();
}
