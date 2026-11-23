import { Check, ChevronDown, MoreHorizontal } from "lucide-react";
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
            : "as-row-menu"
      }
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

  // Safety net: drop the closed popover even if its exit animation never fires.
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
              className={`${menuPopover()} as-popover`}
              role="menu"
              aria-label={label}
              onKeyDown={onMenuKeyDown}
              data-state={open ? "open" : "closed"}
              data-side={shown?.up ? "top" : "bottom"}
              inert={!open}
              onAnimationEnd={(event) => {
                if (!open && event.target === event.currentTarget) setClosing(null);
              }}
              style={{
                top: shown?.top ?? 0,
                left: shown?.left ?? 0,
                visibility: shown ? "visible" : "hidden",
                transformOrigin: shown ? `${shown.originX}px ${shown.up ? "100%" : "0"}` : undefined,
              }}
            >
              {items.map((item) => (
                <div key={item.id}>
                  {item.separatorBefore ? <div className={menuSeparator()} role="separator" /> : null}
                  {item.href ? (
                    <a
                      role="menuitem"
                      tabIndex={-1}
                      className={`${menuItem()} as-menu__item`}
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
                      className={`${menuItem({ danger: Boolean(item.danger) })} as-menu__item`}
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
