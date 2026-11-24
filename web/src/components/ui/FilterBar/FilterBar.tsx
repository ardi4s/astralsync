import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useSlidingIndicator } from "../../../lib/useSlidingIndicator";
import { SlidingPill } from "../SlidingPill";
import { AnimatedCount } from "../AnimatedCount";
import { filterBar, filterChip, filterChips, filterControls, filterCount, filterMeta, filterPill, filterSwitch, filterSwitchInput } from "./FilterBar.styles";

export type FilterChip = {
  id: string;
  label: string;
  /** Shown after the label in tabular figures; omit when unknown. */
  count?: number;
  icon?: ReactNode;
};

type FilterBarProps = {
  /** Accessible name of the chip group, e.g. "Folders" or "Devices". */
  label: string;
  chips: FilterChip[];
  /** id of the selected chip. */
  value: string;
  onChange: (id: string) => void;
  /** Controls on the right: dropdowns, toggles, layout switch, Select. */
  children?: ReactNode;
  /** Short status text at the far right, e.g. "10 bookmarks". */
  meta?: ReactNode;
};

/** Which ends of a scroll box still hide content, for the edge fades. */
export function overflowEdges(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  return { start: scrollLeft > 1, end: scrollLeft + clientWidth < scrollWidth - 1 };
}

/** Index of the chip an arrow, Home or End key moves focus to, or null. */
export function nextChipIndex(key: string, current: number, total: number): number | null {
  if (total <= 0) return null;
  switch (key) {
    case "ArrowRight":
      return (current + 1) % total;
    case "ArrowLeft":
      return (current - 1 + total) % total;
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return null;
  }
}

/**
 * One row under the page title: filter chips on the left (scroll sideways when
 * they overflow), controls and a count on the right. Chips are toggle buttons
 * (`aria-pressed`); arrow keys move between them, Tab leaves the group.
 */
export function FilterBar({ label, chips, value, onChange, children, meta }: FilterBarProps) {
  const list = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const pill = useSlidingIndicator(list, '[data-chip][aria-pressed="true"]', `${value}|${chips.length}`);

  // Fade the side that hides chips, so a cut-off chip reads as "scroll for more".
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const update = () => {
      const next = overflowEdges(element.scrollLeft, element.clientWidth, element.scrollWidth);
      setEdges((current) => (current.start === next.start && current.end === next.end ? current : next));
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    return () => {
      element.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [chips.length]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>("[data-chip]") ?? [])];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current === -1) return;
    const next = nextChipIndex(event.key, current, buttons.length);
    if (next === null) return;
    event.preventDefault();
    buttons[next].focus();
    buttons[next].scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <div className={filterBar()}>
      <div
        className={filterChips()}
        role="group"
        aria-label={label}
        ref={list}
        onKeyDown={onKeyDown}
        data-fade-start={edges.start ? "true" : undefined}
        data-fade-end={edges.end ? "true" : undefined}
      >
        <SlidingPill className={filterPill()} rect={pill.rect} animate={pill.animate} />
        {chips.map((chip) => {
          const active = chip.id === value;
          return (
            <button
              key={chip.id}
              type="button"
              className={filterChip()}
              data-chip=""
              aria-pressed={active}
              tabIndex={active || (!chips.some((c) => c.id === value) && chip === chips[0]) ? 0 : -1}
              onClick={() => onChange(chip.id)}
            >
              {chip.icon}
              <span>{chip.label}</span>
              {chip.count !== undefined ? <AnimatedCount className={filterCount()} value={chip.count} /> : null}
            </button>
          );
        })}
      </div>
      {children || meta ? (
        <div className={filterControls()}>
          {children}
          {meta ? (
            <span className={filterMeta()} aria-live="polite">
              {typeof meta === "string" || typeof meta === "number" ? <AnimatedCount value={meta} /> : meta}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** "Active only" style switch for the FilterBar controls slot. */
export function FilterSwitch({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className={filterSwitch()}>
      <input type="checkbox" role="switch" className={filterSwitchInput()} checked={checked} onChange={onChange} />
      {children}
    </label>
  );
}
