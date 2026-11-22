import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { PHONE_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import { useTransientBack } from "../../lib/useTransientBack";
import { flickVelocity, sheetOffset, shouldDismissSheet, type DragSample } from "./sheetDrag";

type ModalProps = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  /**
   * Phone sheets only: when `confirmLabel` is set the header becomes
   * Cancel (left), title (center), confirm (right) and the X is hidden.
   */
  confirmLabel?: string;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  confirmPending?: boolean;
  /** id of a form to submit when the confirm button is pressed. */
  confirmForm?: string;
};

type Drag = { pointerId: number; startY: number; offset: number; samples: DragSample[] };

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

// A field inside the dialog can take focus with `autoFocus` before this
// component's effect runs, so document.activeElement is already the wrong
// element by then. Track the last element focused outside any dialog instead.
let lastFocusedOutside: HTMLElement | null = null;
if (typeof document !== "undefined") {
  document.addEventListener(
    "focusin",
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target && !target.closest('[role="dialog"]')) lastFocusedOutside = target;
    },
    true,
  );
}

const SETTLE_MS = 220;

export function Modal({
  open,
  title,
  description,
  children,
  footer,
  onClose,
  confirmLabel,
  onConfirm,
  confirmDisabled,
  confirmPending,
  confirmForm,
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const phone = useMediaQuery(PHONE_QUERY);
  const barHeader = phone && Boolean(confirmLabel);

  // Android/browser back closes a sheet instead of leaving the page.
  useTransientBack(open && phone, onClose);

  useEffect(() => {
    if (!open) return;
    const previous = lastFocusedOutside ?? (document.activeElement as HTMLElement | null);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    window.requestAnimationFrame(() => first?.focus());

    return () => {
      document.body.style.overflow = originalOverflow;
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;

  function applyDrag(offset: number) {
    const panel = panelRef.current;
    if (!panel) return;
    panel.style.transform = offset > 0 ? `translateY(${offset}px)` : "";
    if (backdropRef.current) {
      const progress = Math.min(1, offset / Math.max(1, panel.offsetHeight));
      backdropRef.current.style.opacity = String(1 - progress);
    }
  }

  function settle(transform: string, opacity: string) {
    const panel = panelRef.current;
    if (!panel) return;
    const transition = `transform ${SETTLE_MS}ms var(--as-ease-out)`;
    panel.style.transition = transition;
    panel.style.transform = transform;
    if (backdropRef.current) {
      backdropRef.current.style.transition = `opacity ${SETTLE_MS}ms var(--as-ease-out)`;
      backdropRef.current.style.opacity = opacity;
    }
  }

  function onDragStart(event: PointerEvent<HTMLDivElement>) {
    if (!phone || event.button > 0) return;
    // Buttons and links in the header stay taps.
    if ((event.target as Element).closest("button, a, input, select, textarea")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const panel = panelRef.current;
    if (!panel) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    panel.style.transition = "none";
    panel.style.animation = "none";
    if (backdropRef.current) backdropRef.current.style.transition = "none";
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      offset: 0,
      samples: [{ t: event.timeStamp, y: event.clientY }],
    };
  }

  function onDragMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    current.offset = sheetOffset(event.clientY - current.startY);
    current.samples.push({ t: event.timeStamp, y: event.clientY });
    if (current.samples.length > 8) current.samples.shift();
    applyDrag(current.offset);
  }

  function onDragEnd(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    const panel = panelRef.current;
    if (!panel) return;
    const velocity = event.type === "pointercancel" ? 0 : flickVelocity(current.samples);
    if (event.type !== "pointercancel" && shouldDismissSheet(current.offset, panel.offsetHeight, velocity)) {
      settle("translateY(100%)", "0");
      window.setTimeout(onClose, SETTLE_MS - 20);
    } else {
      settle("translateY(0)", "1");
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !panelRef.current) return;

    const focusable = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    ).filter((element) => element.offsetParent !== null);
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // Portal to <body>: a dialog opened from inside a row would otherwise share
  // the row's stacking context and sit under the fixed tab bar.
  return createPortal(
    <div
      className="as-dialog"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div ref={backdropRef} className="as-dialog__backdrop" aria-hidden="true" />
      <div
        ref={panelRef}
        className="as-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div
          className="as-dialog__drag"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          <div className="as-dialog__grabber" aria-hidden="true" />
          {barHeader ? (
            <div className="as-dialog__header as-dialog__header--bar">
              <button type="button" className="as-navbtn" onClick={onClose}>
                Cancel
              </button>
              <h2 className="as-dialog__title" id={titleId}>
                {title}
              </h2>
              <button
                type={confirmForm ? "submit" : "button"}
                form={confirmForm}
                className="as-navbtn as-navbtn--strong"
                onClick={confirmForm ? undefined : onConfirm}
                disabled={confirmDisabled || confirmPending}
                aria-busy={confirmPending || undefined}
              >
                {confirmPending ? <Loader2 className="as-spin" size={16} aria-hidden="true" /> : null}
                {confirmLabel}
              </button>
            </div>
          ) : (
            <div className="as-dialog__header">
              <div>
                <h2 className="as-dialog__title" id={titleId}>
                  {title}
                </h2>
                {description ? <p className="as-dialog__description">{description}</p> : null}
              </div>
              <button
                type="button"
                className="as-icon-button as-icon-button--sm"
                onClick={onClose}
                aria-label="Close dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        {barHeader && description ? (
          <p className="as-dialog__description as-dialog__description--bar">{description}</p>
        ) : null}
        {children}
        {footer ? <div className="as-dialog__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
