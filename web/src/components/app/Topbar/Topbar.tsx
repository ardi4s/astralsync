import { PanelLeftClose, PanelLeftOpen, Search, User } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { PAGE_SEARCH_DEBOUNCE_MS, pageSearchFor, withQuery } from "../../../lib/pageSearch";
import { useFleetStatus } from "../../../lib/useFleetStatus";
import { isSearchShortcut } from "../../../lib/searchShortcut";
import { BrandMark } from "../BrandMark";
import { cn } from "../../../lib/cn";
import { controlBase } from "../../ui/FormControl";
import { iconButton } from "../../ui/IconButton";
import { iconTile } from "../../ui/IconTile/IconTile.styles";
import { PressButton } from "../../ui/Pressable";
import {
  accountLink,
  accountDetail,
  accountMeta,
  accountName,
  brand,
  left,
  right,
  search,
  searchInput,
  searchKey,
  sidebarToggle,
  status,
  statusDot,
  topbar,
} from "./Topbar.styles";

type TopbarProps = {
  sidebarOpen?: boolean;
  /** Desktop only. Omitted on phones, where there is no sidebar to toggle. */
  onToggleSidebar?: () => void;
};

/** Cmd on Apple platforms, Ctrl elsewhere, for the shortcut hint. */
const shortcutLabel =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘B" : "Ctrl+B";

export function Topbar({ sidebarOpen = true, onToggleSidebar }: TopbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const page = pageSearchFor(location.pathname);
  const urlQuery = new URLSearchParams(location.search).get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const timer = useRef<number | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const fleet = useFleetStatus();

  // "/" jumps to the search field from anywhere on the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event) || !input.current?.offsetParent) return;
      event.preventDefault();
      input.current.focus();
      input.current.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Follow the URL (chips, back/forward, a cleared filter) unless a keystroke is pending.
  useEffect(() => {
    if (timer.current === undefined) setQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function onChange(value: string) {
    setQuery(value);
    if (!page.filtersPage) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      navigate({ pathname: location.pathname, search: withQuery(location.search, value) }, { replace: true });
    }, PAGE_SEARCH_DEBOUNCE_MS);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (page.filtersPage) {
      navigate({ pathname: location.pathname, search: withQuery(location.search, query) }, { replace: true });
      return;
    }
    navigate(`/search${withQuery("", query)}`);
  }

  return (
    <header className={topbar()}>
      <div className={left()}>
        {onToggleSidebar ? (
          <PressButton
            className={cn(iconButton(), sidebarToggle())}
            aria-controls="app-sidebar"
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
            title={`${sidebarOpen ? "Hide" : "Show"} sidebar (${shortcutLabel})`}
            onClick={onToggleSidebar}
          >
            {sidebarOpen ? <PanelLeftClose size={16} aria-hidden="true" /> : <PanelLeftOpen size={16} aria-hidden="true" />}
          </PressButton>
        ) : null}
        <Link className={brand()} to="/" aria-label="AstralSync home">
          <BrandMark size={22} />
        </Link>

        <form className={search()} onSubmit={handleSubmit} role="search">
          <label className="visually-hidden" htmlFor="global-search">
            {page.label}
          </label>
          <Search size={16} aria-hidden="true" style={{ display: "none" }} />
          <input
            id="global-search"
            className={cn(controlBase(), searchInput())}
            type="search"
            name="q"
            value={query}
            ref={input}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              if (query) onChange("");
              else event.currentTarget.blur();
            }}
            placeholder={page.placeholder}
            autoComplete="off"
            aria-keyshortcuts="/"
          />
          <kbd className={searchKey()} aria-hidden="true">
            /
          </kbd>
        </form>
      </div>

      <div className={right()}>
        {fleet ? (
          <Link className={status()} to="/devices">
            <span className={statusDot({ tone: fleet.tone })} />
            {fleet.text}
          </Link>
        ) : null}
        <Link className={accountLink()} to="/settings">
          <span className={accountMeta()}>
            <span className={accountName()}>Owner</span>
            <span className={accountDetail()}>Self-hosted</span>
          </span>
          <span className={iconTile()} aria-hidden="true">
            <User size={16} />
          </span>
          <span className="visually-hidden">Open settings</span>
        </Link>
      </div>
    </header>
  );
}
