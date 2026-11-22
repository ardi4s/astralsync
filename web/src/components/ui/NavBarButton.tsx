import type { ReactNode } from "react";
import { PushLink } from "./PushLink";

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
  const classes = [
    "as-navbtn",
    "as-press--bar",
    icon && !children ? "as-navbtn--icon" : "",
    strong ? "as-navbtn--strong" : "",
    destructive ? "as-navbtn--danger" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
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
