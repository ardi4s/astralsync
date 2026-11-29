import { ChevronLeft } from "lucide-react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../../../lib/useMediaQuery";
import { isScrolled } from "../../../lib/tabBarScroll";
import { BAR_TITLE_RANGE, LARGE_TITLE_RANGE, scrollEdgeOpacity } from "../../../lib/motion";
import { NavBarButton } from "../../ui/NavBarButton";
import {
  actions as actionsClass,
  copy,
  description as descriptionClass,
  header,
  largeHeader,
  largeTitle,
  navbar,
  navbarSide,
  navbarTitle,
  scrollEdge,
  search as searchClass,
  subtitle as subtitleClass,
  title as titleClass,
} from "./PageHeader.styles";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Mobile only. Short line under the large title, such as a count or a sync status. */
  subtitle?: ReactNode;
  /** Mobile only. Left slot of the navigation bar. Overrides the back button. */
  navLeading?: ReactNode;
  /** Mobile only. Right slot of the navigation bar. Use `NavBarButton` / `ActionMenu` with `trigger`. */
  navTrailing?: ReactNode;
  /** Mobile only. Search field rendered under the large title. */
  search?: ReactNode;
  /** Mobile only. Shows a back button in the navigation bar that links here. */
  backTo?: string;
  /** Mobile only. Text next to the back chevron. Defaults to "Back". */
  backLabel?: string;
  /** Mobile only. Navigation bar only: no large title (the page draws its own heading, as the Detail screen does). */
  bare?: boolean;
};

/**
 * Desktop: title, description and actions, as before.
 * Mobile (≤960px): a sticky navigation bar whose small title appears once the large title
 * has scrolled away. `description` and `actions` are not shown on mobile.
 */
export function PageHeader({
  title,
  description,
  actions,
  subtitle,
  navLeading,
  navTrailing,
  search,
  backTo,
  backLabel,
  bare,
}: PageHeaderProps) {
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);

  if (!mobile) {
    return (
      <header className={header()}>
        <div className={copy()}>
          <h1 className={titleClass()}>{title}</h1>
          {description ? <p className={descriptionClass()}>{description}</p> : null}
        </div>
        {actions ? <div className={actionsClass()}>{actions}</div> : null}
      </header>
    );
  }

  return (
    <MobileHeader
      title={title}
      subtitle={subtitle}
      search={search}
      bare={bare}
      leading={
        navLeading ??
        (backTo ? (
          <NavBarButton to={backTo} aria-label={backLabel ? `Back to ${backLabel}` : "Back"}>
            <ChevronLeft size={22} aria-hidden="true" />
            {backLabel ?? "Back"}
          </NavBarButton>
        ) : null)
      }
      trailing={navTrailing}
    />
  );
}

type MobileHeaderProps = {
  title: string;
  subtitle?: ReactNode;
  search?: ReactNode;
  leading: ReactNode;
  trailing: ReactNode;
  bare?: boolean;
};

function MobileHeader({ title, subtitle, search, leading, trailing, bare }: MobileHeaderProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Scroll-linked, like UIKit: the large title fades and shrinks towards its
  // leading edge over the first 40 px, the bar title fades and rises in from
  // 40 to 72 px, after the large one is gone, so the two never show together. Reduced motion keeps the fades and drops the movement.
  const { scrollY } = useScroll();
  const reduced = useReducedMotion();
  const titleOpacity = useTransform(scrollY, LARGE_TITLE_RANGE, [1, 0]);
  const titleScale = useTransform(scrollY, LARGE_TITLE_RANGE, [1, 0.88]);
  const barOpacity = useTransform(scrollY, BAR_TITLE_RANGE, [0, 1]);
  const barY = useTransform(scrollY, BAR_TITLE_RANGE, [6, 0]);
  // The blur and tint layer under the status bar and bar fades in as content scrolls under it.
  const edgeOpacity = useTransform(scrollY, (y) => scrollEdgeOpacity(y));
  // Once content is under the capsules their shadow deepens, as the tab bar's does.
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(isScrolled(y)));

  // The small title shows only once the large one has scrolled under the bar.
  useEffect(() => {
    if (bare) return;
    const heading = titleRef.current;
    const bar = barRef.current;
    if (!heading || !bar || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setCollapsed(!entry.isIntersecting && entry.boundingClientRect.top < bar.offsetHeight);
      },
      { rootMargin: `-${bar.offsetHeight}px 0px 0px 0px`, threshold: 0 },
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, [bare]);

  return (
    <>
      <div ref={barRef} className={navbar()} data-navbar="" data-collapsed={collapsed ? "true" : "false"}>
        <motion.div className={scrollEdge()} aria-hidden="true" data-scroll-edge="" style={{ opacity: edgeOpacity }} />
        <div className={navbarSide({ side: "start" })} data-navbar-side="" data-glass="nav-side" data-scrolled={scrolled}>{leading}</div>
        <motion.span
          className={navbarTitle()}
          aria-hidden="true"
          style={{ opacity: barOpacity, y: reduced ? 0 : barY }}
        >
          {bare ? "" : title}
        </motion.span>
        <div className={navbarSide({ side: "end" })} data-navbar-side="" data-glass="nav-side" data-scrolled={scrolled}>{trailing}</div>
      </div>
      {bare ? null : <header className={largeHeader()}>
        <motion.h1
          ref={titleRef}
          className={largeTitle()}
          style={reduced ? { opacity: titleOpacity } : { opacity: titleOpacity, scale: titleScale, transformOrigin: "left center" }}
        >
          {title}
        </motion.h1>
        {subtitle ? <div className={subtitleClass()}>{subtitle}</div> : null}
        {search ? <div className={searchClass()}>{search}</div> : null}
      </header>}
    </>
  );
}
