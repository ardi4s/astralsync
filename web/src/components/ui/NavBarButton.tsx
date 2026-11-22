import type { ReactNode } from "react";
import { Link } from "react-router-dom";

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
  "aria-label": ariaLabel,
}: NavBarButtonProps) {
  const classes = [
    "as-navbtn",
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
      <Link className={classes} to={to} aria-label={ariaLabel}>
        {content}
      </Link>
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
