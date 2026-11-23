import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { PushLink } from "../PushLink";
import { navBarButton } from "./NavBarButton.styles";

type NavBarButtonProps = {
  /** Visible text, for example "Done". Omit for an icon-only button. */
  children?: ReactNode;
  /** Icon-only buttons need `aria-label`. */
  icon?: ReactNode;
  "aria-label"?: string;
  onClick?: () => void;
  /** Renders a router link instead of a button. */
  to?: string;
  disabled?: boolean;
  /** Heavier weight for the finishing action ("Done", "Save"). */
  strong?: boolean;
  /** Danger colour for destructive actions. */
  destructive?: boolean;
  className?: string;
  /** Direction of the page transition for `to`. Nav-bar links are Back links, so "back" by default. */
  transition?: "forward" | "back";
};

/**
 * A button for the navigation bar slots: 44px target, opacity on press, no chrome.
 * Use it in `PageHeader` `navLeading` / `navTrailing`.
 */
export function NavBarButton({
  children,
  icon,
  onClick,
  to,
  disabled,
  strong,
  destructive,
  className = "",
  transition = "back",
  "aria-label": ariaLabel,
}: NavBarButtonProps) {
  // `as-press--bar` owns the press fade on the PWA until task 4 (ios/motion.css).
  const classes = cn(
    navBarButton({ icon: Boolean(icon && !children), strong: Boolean(strong), destructive: Boolean(destructive) }),
    "as-press--bar",
    className,
  );
  const content = (
    <>
      {icon}
      {children}
    </>
  );

  if (to && !disabled) {
    return (
      <PushLink className={classes} to={to} direction={transition} aria-label={ariaLabel}>
        {content}
      </PushLink>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
    >
      {content}
    </button>
  );
}
