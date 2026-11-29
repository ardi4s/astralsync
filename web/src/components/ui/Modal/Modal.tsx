import { animate, motion, useMotionValue, useReducedMotion, type AnimationPlaybackControls } from "motion/react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { MOBILE_SHELL_QUERY, PHONE_QUERY, useMediaQuery } from "../../../lib/useMediaQuery";
import { haptic } from "../../../lib/haptics";
import { DURATIONS, EASE_NAV, EASE_OUT, FADE_REDUCED, MOTION, PLAYED, fade, sheetDismissDuration } from "../../../lib/motion";
import { useTransientBack } from "../../../lib/useTransientBack";
import { navBarButton } from "../NavBarButton";
import {
  dialogBackdrop,
  dialogDescription,
  dialogDrag,
  dialogFooter,
  dialogGrabber,
  dialogHeader,
  dialogPanel,
  dialogRoot,
  dialogTitle,
} from "./Modal.styles";
import { flickVelocity, sheetOffset, sheetRelease, type DragSample } from "./sheetDrag";
import { iconButton } from "../IconButton";
import { PressButton } from "../Pressable";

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
  /** Phone: a centred alert card (scale-in, no drag) instead of a bottom sheet. */
  alert?: boolean;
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
  alert = false,
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const phone = useMediaQuery(PHONE_QUERY);
  const shell = useMediaQuery(MOBILE_SHELL_QUERY);
  const reduced = useReducedMotion();
  const barHeader = phone && Boolean(confirmLabel);
  const alertMode = phone && alert;
  const sheet = phone && !alert;
  // The sheet's position and the backdrop's dimming: one value each, shared by
  // the entrance, the drag and the release, so a grab mid-spring starts from
  // where the sheet is on screen.
  const y = useMotionValue(0);
  const panelOpacity = useMotionValue(1);
  const scale = useMotionValue(1);
  const backdropOpacity = useMotionValue(1);
  const running = useRef<AnimationPlaybackControls[]>([]);

  function stopAll() {
    for (const controls of running.current) controls.stop();
    running.current = [];
  }

  function play(...controls: AnimationPlaybackControls[]) {
    running.current.push(...controls);
  }

  // Entrance. Phones: the sheet springs up from the bottom edge (no overshoot,
  // it must never lift off the edge); reduced motion fades it in. The phone and
  // tablet shell also fade the backdrop in. Wider screens appear at once.
  useLayoutEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (shell) {
      backdropOpacity.jump(0);
      play(animate(backdropOpacity, 1, { duration: DURATIONS.overlay, ease: EASE_OUT }));
    } else {
      // Desktop: the backdrop fades in with the panel (fast, 200 ms).
      backdropOpacity.jump(0);
      play(animate(backdropOpacity, 1, { duration: MOTION.fast, ease: EASE_OUT }));
    }
    if (sheet && panel) {
      if (reduced) {
        panelOpacity.jump(0);
        play(animate(panelOpacity, 1, fade(FADE_REDUCED)));
      } else {
        y.jump(panel.offsetHeight);
        play(animate(y, 0, PLAYED.smooth400));
      }
    } else if (alertMode) {
      // An alert pops in from slightly smaller; reduced motion only fades.
      panelOpacity.jump(0);
      if (reduced) {
        play(animate(panelOpacity, 1, fade(FADE_REDUCED)));
      } else {
        scale.jump(0.9);
        play(
          animate(scale, 1, PLAYED.snappy380),
          animate(panelOpacity, 1, { duration: DURATIONS.popover, ease: EASE_OUT }),
        );
      }
    }
    if (!sheet && !alertMode && panel) {
      // A centred dialog (desktop and tablet): fades in from 97% (reduced motion: fade only).
      panelOpacity.jump(0);
      if (reduced) {
        play(animate(panelOpacity, 1, fade(FADE_REDUCED)));
      } else {
        scale.jump(0.97);
        play(
          animate(scale, 1, { duration: MOTION.fast, ease: EASE_OUT }),
          animate(panelOpacity, 1, { duration: MOTION.fast, ease: EASE_OUT }),
        );
      }
    }
    return () => {
      stopAll();
      scale.jump(1);
      y.jump(0);
      panelOpacity.jump(1);
      backdropOpacity.jump(1);
    };
    // Only on opening: a resize while open must not replay the entrance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
    y.set(offset);
    const progress = Math.min(1, Math.max(0, offset) / Math.max(1, panel.offsetHeight));
    backdropOpacity.set(1 - progress);
  }

  /** Cancelled drag: the sheet springs back from where the finger left it, carrying its speed. */
  function springBack(moved: boolean, velocity: number) {
    play(
      animate(y, 0, { ...PLAYED.smooth400, velocity: velocity * 1000 }),
      animate(backdropOpacity, 1, { duration: DURATIONS.popover, ease: EASE_OUT }),
    );
    if (moved) haptic("light");
  }

  /** Committed dismiss: leaves at the finger's speed, never slower than the flick. */
  function flyAway(height: number, remaining: number, velocity: number) {
    const duration = sheetDismissDuration(remaining, velocity);
    play(
      animate(y, height, { duration: duration / 1000, ease: EASE_NAV }),
      animate(backdropOpacity, 0, { duration: duration / 1000, ease: EASE_OUT }),
    );
    haptic("light");
    window.setTimeout(onClose, Math.max(0, duration - 20));
  }

  function onDragStart(event: PointerEvent<HTMLDivElement>) {
    if (!sheet || event.button > 0) return;
    // Buttons and links in the header stay taps.
    if ((event.target as Element).closest("button, a, input, select, textarea")) return;
    if (reduced) return;
    if (!panelRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // Grabbing a sheet mid-spring: stop it where it is on screen and go on from there.
    stopAll();
    const live = Math.max(0, y.get());
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY - live,
      offset: live,
      samples: [{ t: event.timeStamp, y: event.clientY }],
    };
  }

  function onDragMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    const panel = panelRef.current;
    if (!current || !panel || current.pointerId !== event.pointerId) return;
    current.offset = sheetOffset(event.clientY - current.startY, panel.offsetHeight);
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
    const cancelled = event.type === "pointercancel";
    const velocity = cancelled ? 0 : flickVelocity(current.samples);
    const release = sheetRelease(current.offset, panel.offsetHeight, velocity, cancelled);
    if (release.action === "dismiss") flyAway(panel.offsetHeight, release.remaining, velocity);
    else springBack(current.offset !== 0, velocity);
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
      className={dialogRoot({ alert })}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <motion.div
        ref={backdropRef}
        className={dialogBackdrop({ alert })}
        aria-hidden="true"
        style={{ opacity: backdropOpacity }}
      />
      <motion.div
        ref={panelRef}
        style={{ y, opacity: panelOpacity, scale }}
        className={dialogPanel({ alert })}
        data-large-controls=""
        data-glass-panel=""
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div
          className={dialogDrag()}
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          {alertMode ? null : <div className={dialogGrabber()} aria-hidden="true" />}
          {barHeader ? (
            <div className={dialogHeader({ bar: true })} data-bar-header="">
              <button type="button" className={navBarButton()} onClick={onClose}>
                Cancel
              </button>
              <h2 className={dialogTitle({ bar: true })} id={titleId}>
                {title}
              </h2>
              <button
                type={confirmForm ? "submit" : "button"}
                form={confirmForm}
                className={navBarButton({ strong: true })}
                onClick={confirmForm ? undefined : onConfirm}
                disabled={confirmDisabled || confirmPending}
                aria-busy={confirmPending || undefined}
              >
                {confirmPending ? <Loader2 className="animate-spin motion-reduce:animate-none" size={16} aria-hidden="true" /> : null}
                {confirmLabel}
              </button>
            </div>
          ) : (
            <div className={dialogHeader({ alert })}>
              <div>
                <h2 className={dialogTitle()} id={titleId}>
                  {title}
                </h2>
                {description ? <p className={dialogDescription()}>{description}</p> : null}
              </div>
              {alertMode ? null : (
                <PressButton className={iconButton({ size: "sm" })} onClick={onClose} aria-label="Close dialog">
                  <X size={16} aria-hidden="true" />
                </PressButton>
              )}
            </div>
          )}
        </div>
        {barHeader && description ? (
          <p className={dialogDescription({ bar: true })}>{description}</p>
        ) : null}
        {children}
        {footer ? <div className={dialogFooter({ alert })} data-dialog-footer="">{footer}</div> : null}
      </motion.div>
    </div>,
    document.body,
  );
}
