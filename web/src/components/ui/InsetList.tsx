import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { PushLink } from "./PushLink";

type InsetListProps = {
  /** Small heading above the group. */
  header?: ReactNode;
  /** Control on the right of the header, for example a "See All" link. */
  headerAction?: ReactNode;
  /** Explanatory text under the group. */
  footer?: ReactNode;
  /** Accessible name for the list when there is no visible header. */
  "aria-label"?: string;
  className?: string;
  children: ReactNode;
};

/** An inset grouped list: rounded group, hairline separators inset to the text edge. */
export function InsetList({
  header,
  headerAction,
  footer,
  className = "",
  children,
  "aria-label": ariaLabel,
}: InsetListProps) {
  return (
    <section className={`as-inset ${className}`.trim()}>
      {header || headerAction ? (
        <div className="as-inset__heading">
          <h2 className="as-inset__header">{header}</h2>
          {headerAction ? <div className="as-inset__header-action">{headerAction}</div> : null}
        </div>
      ) : null}
      <ul className="as-inset__list" aria-label={header ? undefined : ariaLabel}>
        {children}
      </ul>
      {footer ? <p className="as-inset__footer">{footer}</p> : null}
    </section>
  );
}

type InsetListRowProps = {
  /** 32px box at the start: an icon, favicon or avatar. Separators inset past it. */
  leading?: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Value text or status shown at the end, inside the tappable area. */
  trailing?: ReactNode;
  /**
   * Controls that must not sit inside the tappable area, such as a "⋯" `ActionMenu`.
   * Rendered after the row's main link/button.
   */
  accessory?: ReactNode;
  /** Shows a disclosure chevron. Defaults to true when the row navigates with `to`. */
  chevron?: boolean;
  to?: string;
  href?: string;
  onClick?: () => void;
  destructive?: boolean;
  /** Replaces the whole row content (still wrapped in the row and its separator). */
  children?: ReactNode;
  className?: string;
  /** Accessible name for the tappable area when the visible text is not enough. */
  "aria-label"?: string;
};

export function InsetListRow({
  leading,
  title,
  subtitle,
  trailing,
  accessory,
  chevron,
  to,
  href,
  onClick,
  destructive,
  children,
  className = "",
  "aria-label": ariaLabel,
}: InsetListRowProps) {
  const interactive = Boolean(to || href || onClick);
  const showChevron = chevron ?? Boolean(to);

  const body = (
    <>
      {leading ? (
        <span className="as-inset__leading">{leading}</span>
      ) : null}
      <span className="as-inset__text">
        {title ? <span className="as-inset__title">{title}</span> : null}
        {subtitle ? <span className="as-inset__subtitle">{subtitle}</span> : null}
      </span>
      {trailing ? <span className="as-inset__trailing">{trailing}</span> : null}
      {showChevron ? (
        <ChevronRight className="as-inset__chevron" size={16} aria-hidden="true" />
      ) : null}
    </>
  );

  let main: ReactNode;
  if (children) {
    main = children;
  } else if (to) {
    main = (
      <PushLink className="as-inset__main as-press--row" to={to} aria-label={ariaLabel}>
        {body}
      </PushLink>
    );
  } else if (href) {
    main = (
      <a
        className="as-inset__main as-press--row"
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={ariaLabel}
      >
        {body}
      </a>
    );
  } else if (onClick) {
    main = (
      <button type="button" className="as-inset__main as-press--row" onClick={onClick} aria-label={ariaLabel}>
        {body}
      </button>
    );
  } else {
    main = <div className="as-inset__main">{body}</div>;
  }

  return (
    <li
      className={`as-inset__row ${className}`.trim()}
      data-leading={leading ? "true" : undefined}
      data-destructive={destructive ? "true" : undefined}
      data-interactive={interactive ? "true" : undefined}
    >
      {main}
      {accessory ? <div className="as-inset__accessory">{accessory}</div> : null}
    </li>
  );
}
