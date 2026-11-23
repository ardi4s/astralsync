import { forwardRef, type MouseEvent } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { isPlainLeftClick, type NavDir } from "../../../lib/navTransition";
import { useTransitionNavigate } from "../../../lib/useTransitionNavigate";

type PushLinkProps = Omit<LinkProps, "viewTransition"> & {
  /** "forward" slides the new page in from the right, "back" reverses it. Default "forward". */
  direction?: NavDir;
};

/**
 * A router `Link` that plays the iOS push (or pop) transition on phones.
 * Same props as `Link`; on desktop or without View Transitions it is a plain link.
 */
export const PushLink = forwardRef<HTMLAnchorElement, PushLinkProps>(function PushLink(
  { direction = "forward", onClick, to, replace, state, target, ...rest },
  ref,
) {
  const go = useTransitionNavigate();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (!isPlainLeftClick(event) || (target && target !== "_self")) return;
    event.preventDefault();
    go(to, direction, { replace, state });
  }

  return (
    <Link ref={ref} to={to} replace={replace} state={state} target={target} onClick={handleClick} {...rest} />
  );
});
