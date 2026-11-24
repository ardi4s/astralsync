import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import {
  Bookmark,
  Clock3,
  LayoutDashboard,
  MonitorSmartphone,
  PanelLeft,
  PanelsTopLeft,
  Plus,
  Search,
  Settings,
  Moon,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { getBookmarks } from "../../../lib/api";
import { useTheme } from "../../../lib/auth";
import { isPaletteShortcut, nextActive, rankCommands, type Command } from "../../../lib/commandPalette";
import { hostname } from "../../../lib/format";
import {
  backdrop,
  empty,
  favicon,
  field,
  footer,
  footerHint,
  group,
  hint,
  icon,
  input as inputClass,
  item,
  kbd,
  label,
  list,
  palette,
  panel,
  searchIcon,
} from "./CommandPalette.styles";
import { DURATIONS, EASE_STANDARD, PLAYED, fade } from "../../../lib/motion";

type Entry = Command & { icon: ReactNode; run: () => void };

type CommandPaletteProps = {
  onToggleSidebar?: () => void;
};

const ICON = { size: 16, "aria-hidden": true } as const;

/**
 * Cmd/Ctrl+K: jump to a page, run an action, or open a bookmark by typing.
 * A modal combobox: focus stays in the field, arrows move the active row,
 * Enter runs it, Escape closes and returns focus. Desktop only.
 */
export function CommandPalette({ onToggleSidebar }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { resolved, setTheme } = useTheme();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  const listId = useId();

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isPaletteShortcut(event)) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    restore.current = document.activeElement as HTMLElement | null;
    setQuery("");
    setActive(0);
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      restore.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const bookmarks = useQuery({
    queryKey: ["bookmarks", "palette"],
    queryFn: () => getBookmarks({}),
    enabled: open,
    staleTime: 60_000,
  });

  const entries = useMemo<Entry[]>(() => {
    const go = (href: string) => () => navigate(href);
    const base: Entry[] = [
      { id: "go-overview", group: "Go to", label: "Overview", icon: <LayoutDashboard {...ICON} />, run: go("/") },
      { id: "go-bookmarks", group: "Go to", label: "Bookmarks", icon: <Bookmark {...ICON} />, run: go("/bookmarks") },
      { id: "go-history", group: "Go to", label: "History", icon: <Clock3 {...ICON} />, run: go("/history") },
      { id: "go-tabs", group: "Go to", label: "Open tabs", icon: <PanelsTopLeft {...ICON} />, run: go("/tabs") },
      { id: "go-devices", group: "Go to", label: "Devices", icon: <MonitorSmartphone {...ICON} />, run: go("/devices") },
      { id: "go-settings", group: "Go to", label: "Settings", icon: <Settings {...ICON} />, run: go("/settings") },
      {
        id: "add",
        group: "Actions",
        label: "Add bookmark",
        keywords: ["new", "save", "create"],
        icon: <Plus {...ICON} />,
        run: go("/bookmarks?new=1"),
      },
      {
        id: "pair",
        group: "Actions",
        label: "Pair a browser",
        keywords: ["device", "extension", "code"],
        icon: <MonitorSmartphone {...ICON} />,
        run: go("/devices"),
      },
      {
        id: "theme",
        group: "Actions",
        label: resolved === "dark" ? "Switch to light theme" : "Switch to dark theme",
        keywords: ["theme", "dark", "light", "appearance"],
        icon: <Moon {...ICON} />,
        run: () => setTheme(resolved === "dark" ? "light" : "dark"),
      },
    ];
    if (onToggleSidebar) {
      base.push({
        id: "sidebar",
        group: "Actions",
        label: "Toggle sidebar",
        hint: "⌘B",
        icon: <PanelLeft {...ICON} />,
        run: onToggleSidebar,
      });
    }
    const marks: Entry[] = (bookmarks.data?.bookmarks ?? []).map((bookmark) => ({
      id: `bm-${bookmark.id}`,
      group: "Bookmarks",
      label: bookmark.title || hostname(bookmark.url),
      hint: hostname(bookmark.url),
      keywords: [bookmark.url, bookmark.folderName, ...bookmark.tags.map((tag) => tag.name)],
      icon: bookmark.faviconUrl ? (
        <img className={favicon()} src={bookmark.faviconUrl} alt="" aria-hidden="true" />
      ) : (
        <Bookmark {...ICON} />
      ),
      run: () => window.open(bookmark.url, "_blank", "noopener,noreferrer"),
    }));
    return [...base, ...marks];
  }, [bookmarks.data?.bookmarks, navigate, onToggleSidebar, resolved, setTheme]);

  const results = useMemo(() => rankCommands(entries, query) as Entry[], [entries, query]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  function run(entry: Entry | undefined) {
    if (!entry) return;
    setOpen(false);
    // Let focus return before navigating, so the new page can take it.
    requestAnimationFrame(entry.run);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      run(results[active]);
      return;
    }
    if (event.key === "Tab") {
      // Single focus stop: the field. Keeps focus inside the dialog.
      event.preventDefault();
      return;
    }
    const next = nextActive(event.key, active, results.length);
    if (next !== null) {
      event.preventDefault();
      setActive(next);
    }
  }

  if (!open) return null;

  let lastGroup = "";
  return createPortal(
    <div className={palette()} onKeyDown={onKeyDown}>
      <motion.div
        className={backdrop()}
        onClick={() => setOpen(false)}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={reduced ? fade() : { duration: DURATIONS.popover, ease: EASE_STANDARD }}
      />
      <motion.div
        className={panel()}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduced ? fade() : PLAYED.snappy380}
      >
        <div className={field()}>
          <Search size={16} aria-hidden="true" className={searchIcon()} />
          <input
            ref={input}
            className={inputClass()}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            aria-label="Search commands and bookmarks"
            placeholder="Search commands and bookmarks…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className={kbd()}>Esc</kbd>
        </div>
        <ul className={list()} id={listId} role="listbox" aria-label="Results">
          {results.length === 0 ? (
            <li className={empty()} role="presentation">
              {bookmarks.isLoading ? "Loading bookmarks…" : `No results for “${query}”`}
            </li>
          ) : (
            results.map((entry, index) => {
              const heading = entry.group !== lastGroup ? entry.group : null;
              lastGroup = entry.group;
              return (
                <li key={entry.id} role="presentation">
                  {heading ? (
                    <div className={group()} role="presentation">
                      {heading}
                    </div>
                  ) : null}
                  <div
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    className={item()}
                    onMouseMove={() => index !== active && setActive(index)}
                    onClick={() => run(entry)}
                  >
                    <span className={icon()}>{entry.icon}</span>
                    <span className={label()}>{entry.label}</span>
                    {entry.hint ? <span className={hint()}>{entry.hint}</span> : null}
                  </div>
                </li>
              );
            })
          )}
        </ul>
        <div className={footer()} aria-hidden="true">
          <span className={footerHint()}><kbd className={kbd()}>↑</kbd><kbd className={kbd()}>↓</kbd> to move</span>
          <span className={footerHint()}><kbd className={kbd()}>↵</kbd> to open</span>
          <span className={footerHint()}><kbd className={kbd()}>⌘K</kbd> to close</span>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
