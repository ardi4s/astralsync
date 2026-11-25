import { Check, ChevronDown, MoreHorizontal } from "lucide-react";
import { animate, useReducedMotion } from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../../../lib/cn";
import { holdEndFrame } from "../../../lib/holdEndFrame";
import { EASE_NAV, EASE_STANDARD, PLAYED, fade } from "../../../lib/motion";
import { PHONE_QUERY, useMediaQuery } from "../../../lib/useMediaQuery";
import { Modal } from "../Modal";
import { navBarButton } from "../NavBarButton";
import {
  dropdownChevron,
  dropdownTrigger,
  menuCheck,
  menuItem,
  menuPopover,
  menuSeparator,
  rowMenuTrigger,
  sheetAction,
  sheetActions,
} from "./ActionMenu.styles";

export type MenuItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Runs after the menu closes. Omit when `href` is set. */
  onSelect?: () => void;
  /** Renders a link that opens in a new tab. */
  href?: string;
  danger?: boolean;
  separatorBefore?: boolean;
  /** Marks the current choice in a group of options (sort order, layout). Shows a check. */
  checked?: boolean;
};

/** A custom trigger, for example a "View" button in the navigation bar. */
export type MenuTrigger = {
  icon?: ReactNode;
  /** Visible text next to the icon. The accessible name stays the menu's `label`. */
  text?: string;
  className?: string;
  /**
   * "dropdown": a bordered control showing the current choice and a chevron, in
   * place of a native <select> (whose open list the browser draws, unstyled).
   */
  kind?: "navbar" | "dropdown";
};

type ActionMenuProps = {
  /** Accessible name of the "⋯" button, for example "Actions for Go by Example". */
  label: string;
  /** Heading shown when the menu is a bottom sheet on a phone. */
  title: string;
  description?: string;
  items: MenuItem[];
  /** Replaces the default "⋯" button. */
  trigger?: MenuTrigger;
};

const GAP = 4;

function itemRole(item: MenuItem) {
  return item.checked === undefined ? "menuitem" : "menuitemradio";
}

const MARGIN = 8;

/**
 * One "⋯" button that opens a popover on a pointer device and a bottom sheet on
 * a phone. The popover is portalled to the body so table and card containers
 * cannot clip it.
 */
export function ActionMenu({ label, title, description, items, trigger: custom }: ActionMenuProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; up: boolean; originX: number } | null>(null);
  // Keeps the popover mounted for its exit animation after `open` turns false.
  const [closing, setClosing] = useState<{ top: number; left: number; up: boolean; originX: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Place the popover next to its button, flipping upward near the viewport
  // bottom. Returns false when the button has scrolled out of view.
  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return true;
    const anchor = trigger.getBoundingClientRect();
    if (
      anchor.bottom < 0 ||
      anchor.top > window.innerHeight ||
      anchor.right < 0 ||
      anchor.left > window.innerWidth
    ) {
      return false;
    }
    const size = menu.getBoundingClientRect();
    const left = Math.min(
      Math.max(MARGIN, anchor.right - size.width),
      window.innerWidth - size.width - MARGIN,
    );
    let top = anchor.bottom + GAP;
    let up = false;
    if (top + size.height > window.innerHeight - MARGIN) {
      top = Math.max(MARGIN, anchor.top - size.height - GAP);
      up = true;
    }
    // Grow out of the button: horizontal origin at the button's centre.
    const originX = Math.min(Math.max(anchor.left + anchor.width / 2 - left, 0), size.width);
    setPosition({ top, left, up, originX });
    return true;
  }, []);

  useLayoutEffect(() => {
    if (!open || phone) {
      setPosition((current) => {
        if (current && !phone) setClosing(current);
        return null;
      });
      return;
    }
    if (!place()) setOpen(false);
  }, [open, phone, place]);

  const reducedMotion = useReducedMotion();
  usePopoverMotion(menuRef, open, position, closing, () => setClosing(null));

  useEffect(() => {
    if (open && position) {
      menuRef.current
        ?.querySelector<HTMLElement>('[role^="menuitem"]')
        ?.focus({ preventScroll: true });
    }
  }, [open, position]);

  useEffect(() => {
    if (!open || phone) return;
    // Follow the button while the page scrolls or resizes; close only once it is gone.
    const follow = () => {
      if (!place()) setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("resize", follow);
    window.addEventListener("scroll", follow, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("resize", follow);
      window.removeEventListener("scroll", follow, true);
    };
  }, [open, phone, place]);

  function choose(item: MenuItem) {
    setOpen(false);
    // Return focus first so a dialog opened by the action restores it here on close.
    triggerRef.current?.focus({ preventScroll: true });
    item.onSelect?.();
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const entries = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [],
    );
    const index = entries.indexOf(document.activeElement as HTMLElement);
    const focusAt = (next: number) => entries[(next + entries.length) % entries.length]?.focus();

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusAt(index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusAt(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(entries.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      className={
        custom?.kind === "dropdown"
          ? cn(dropdownTrigger(), custom.className)
          : custom
            ? cn(navBarButton({ icon: !custom.text, transition: "always" }), custom.className)
            : rowMenuTrigger()
      }
      data-row-menu={custom ? undefined : ""}
      aria-label={label}
      aria-haspopup={phone ? "dialog" : "menu"}
      aria-expanded={open}
      onClick={() => setOpen((value) => !value)}
    >
      {custom?.kind === "dropdown" ? (
        <>
          {custom.icon}
          <span>{custom.text}</span>
          <ChevronDown className={dropdownChevron()} size={14} aria-hidden="true" />
        </>
      ) : custom ? (
        <>
          {custom.icon}
          {custom.text}
        </>
      ) : (
        <MoreHorizontal size={18} aria-hidden="true" />
      )}
    </button>
  );

  if (phone) {
    return (
      <>
        {trigger}
        <Modal open={open} onClose={() => setOpen(false)} title={title} description={description}>
          <ul className={sheetActions()}>
            {items.map((item) => (
              <li key={item.id}>
                {item.href ? (
                  <a
                    className={sheetAction()}
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setOpen(false)}
                  >
                    {item.icon}
                    {item.label}
                  </a>
                ) : (
                  <button
                    type="button"
                    className={sheetAction({ danger: Boolean(item.danger) })}
                    aria-pressed={item.checked}
                    onClick={() => choose(item)}
                  >
                    {item.icon}
                    {item.label}
                    {item.checked ? (
                      <Check className={menuCheck()} size={16} aria-hidden="true" />
                    ) : null}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Modal>
      </>
    );
  }

  // Safety net: drop the closed popover even if its exit animation never finishes.
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setClosing(null), 200);
    return () => window.clearTimeout(timer);
  }, [closing]);

  const shown = open ? position : closing;
  return (
    <>
      {trigger}
      {open || closing
        ? createPortal(
            <div
              ref={menuRef}
              className={menuPopover()}
              data-glass="menu"
              role="menu"
              aria-label={label}
              onKeyDown={onMenuKeyDown}
              data-state={open ? "open" : "closed"}
              data-side={shown?.up ? "top" : "bottom"}
              inert={!open}
              style={{
                top: shown?.top ?? 0,
                left: shown?.left ?? 0,
                visibility: shown ? "visible" : "hidden",
                transformOrigin: shown ? `${shown.originX}px ${shown.up ? "100%" : "0"}` : undefined,
                // The entrance's start pose until the first placement. `place()`
                // measures the popover in it, as it did under the old CSS
                // animation, so the popover lands exactly where it always has.
                ...(open && !position && !reducedMotion ? PRE_PLACE_POSE : {}),
              }}
            >
              {items.map((item) => (
                <div key={item.id}>
                  {item.separatorBefore ? <div className={menuSeparator()} role="separator" /> : null}
                  {item.href ? (
                    <a
                      role="menuitem"
                      tabIndex={-1}
                      className={menuItem()}
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setOpen(false)}
                    >
                      {item.icon}
                      {item.label}
                    </a>
                  ) : (
                    <button
                      type="button"
                      role={itemRole(item)}
                      aria-checked={item.checked}
                      tabIndex={-1}
                      className={menuItem({ danger: Boolean(item.danger) })}
                      onClick={() => choose(item)}
                    >
                      {item.icon}
                      {item.label}
                      {item.checked ? (
                        <Check className={menuCheck()} size={14} aria-hidden="true" />
                      ) : null}
                    </button>
                  )}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

const PRE_PLACE_POSE = { opacity: 0, transform: "translateY(-4px) scale(0.94)" } as const;

/** Delay before the menu item at `index` rises in: 15 ms steps, capped at 60 ms. */
export function menuItemDelay(index: number): number {
  return Math.min(Math.max(index, 0), 4) * 0.015;
}

/**
 * The popover grows out of its button on the snappy spring (from 4px towards
 * the button, scale 0.94) and its items follow; it closes smaller and faster.
 * Reduced motion: a short fade both ways.
 */
function usePopoverMotion(
  menuRef: { current: HTMLDivElement | null },
  open: boolean,
  position: { up: boolean } | null,
  closing: unknown,
  onClosed: () => void,
) {
  const reduced = useReducedMotion();
  const entered = useRef(false);

  // Runs once the popover is placed, so the side it grows from is known.
  useLayoutEffect(() => {
    if (!open) {
      entered.current = false;
      return;
    }
    const menu = menuRef.current;
    if (!menu || !position || entered.current) return;
    entered.current = true;
    const items = [...menu.querySelectorAll<HTMLElement>(":scope > div > [role^='menuitem']")];
    if (reduced) {
      animate(menu, { opacity: [0, 1] }, fade()).then(() => holdEndFrame(menu));
      for (const item of items) animate(item, { opacity: [0, 1] }, fade()).then(() => holdEndFrame(item));
      return;
    }
    animate(menu, { opacity: [0, 1], y: [position.up ? 4 : -4, 0], scale: [0.94, 1] }, PLAYED.snappy380).then(() =>
      holdEndFrame(menu),
    );
    items.forEach((item, index) => {
      item.style.opacity = "0";
      animate(item, { opacity: [0, 1], y: [-2, 0] }, { duration: 0.24, ease: EASE_NAV, delay: menuItemDelay(index) }).then(
        () => holdEndFrame(item),
      );
    });
  }, [menuRef, open, position, reduced]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (open || !closing || !menu) return;
    const controls = animate(
      menu,
      reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 },
      reduced ? fade(0.08) : { duration: 0.12, ease: EASE_STANDARD },
    );
    controls.then(onClosed);
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuRef, open, closing, reduced]);
}
