import { Menu, Search, User } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

type TopbarProps = {
  onMenu: () => void;
};

export function Topbar({ onMenu }: TopbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(
    () => new URLSearchParams(location.search).get("q") ?? "",
  );

  useEffect(() => {
    setQuery(new URLSearchParams(location.search).get("q") ?? "");
  }, [location.search]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    navigate(`/search${params.size > 0 ? `?${params.toString()}` : ""}`);
  }

  return (
    <header className="as-topbar">
      <div className="as-topbar__left">
        <button
          className="as-icon-button as-mobile-menu"
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <Menu size={18} aria-hidden="true" />
        </button>

        <form className="as-search" onSubmit={handleSubmit} role="search">
          <label className="as-visually-hidden" htmlFor="global-search">
            Search bookmarks
          </label>
          <Search
            size={16}
            aria-hidden="true"
            className="as-search__icon"
            style={{ display: "none" }}
          />
          <input
            id="global-search"
            className="as-input as-input--search as-search__input"
            type="search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search bookmarks"
            autoComplete="off"
          />
        </form>
      </div>

      <div className="as-topbar__right">
        <span className="as-status as-topbar__status">
          <span className="as-status__dot as-status__dot--success" />
          All devices synced
        </span>
        <Link className="as-account as-link--quiet" to="/settings">
          <span className="as-account__meta">
            <span className="as-account__name">Owner</span>
            <span className="as-account__detail">Self-hosted</span>
          </span>
          <span className="as-device-row__icon" aria-hidden="true">
            <User size={16} />
          </span>
          <span className="as-visually-hidden">Open settings</span>
        </Link>
      </div>
    </header>
  );
}
