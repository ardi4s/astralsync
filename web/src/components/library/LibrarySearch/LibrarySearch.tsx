import { Search } from "lucide-react";
import type { FormEvent } from "react";
import { cn } from "../../../lib/cn";
import { formControl } from "../../ui/FormControl";
import { searchPill } from "../../ui/SearchPill/SearchPill.styles";
import { searchBox, searchForm, searchIcon, searchInput } from "./LibrarySearch.styles";

export function LibrarySearch({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className={searchForm()} onSubmit={onSubmit} role="search">
      <label className="as-visually-hidden" htmlFor="bookmark-search">
        Search bookmarks
      </label>
      <div className={searchBox()}>
        <Search size={16} aria-hidden="true" className={searchIcon()} />
        <input
          id="bookmark-search"
          className={cn("as-input", formControl(), searchPill(), searchInput())}
          type="search"
          enterKeyHint="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Filter by title, URL, or tag"
        />
      </div>
    </form>
  );
}
