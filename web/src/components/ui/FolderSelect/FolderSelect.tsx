import { Check, ChevronsUpDown, Folder as FolderIcon, Inbox as StashIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { cn } from "../../../lib/cn";
import { SEARCH_THRESHOLD, filterFolderOptions, folderOptions } from "../../../lib/folderSelect";
import type { Folder } from "../../../lib/types";
import { formControl } from "../FormControl";
import {
  empty,
  list,
  option as optionClass,
  optionCheck,
  optionIcon,
  optionName,
  optionPath,
  optionText,
  panel,
  trigger,
  triggerHint,
  triggerName,
  triggerText,
} from "./FolderSelect.styles";

type Props = {
  /** The id of the trigger, so a `<label htmlFor>` names it. */
  id: string;
  folders: Folder[];
  /** The chosen folder; "" is the default choice when `defaultLabel` is set. */
  value: string;
  onChange: (id: string) => void;
  /** Label of the "" choice ("Stash", "Top level", "Everything"). Leave out when every choice is a folder. */
  defaultLabel?: string;
  disabled?: boolean;
  describedBy?: string;
};

/**
 * Choose a folder. A field that opens an indented tree under it (a search field once the list
 * is long), instead of the system's full-screen list of "A / B / C" paths. Arrow keys move,
 * Enter picks, Escape closes (and does not close the sheet around it).
 */
export function FolderSelect({ id, folders, value, onChange, defaultLabel, disabled, describedBy }: Props) {
  const listId = useId();
  const options = useMemo(() => folderOptions(folders, defaultLabel), [folders, defaultLabel]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const visible = useMemo(() => filterFolderOptions(options, query), [options, query]);
  const searching = query.trim() !== "";
  const withSearch = options.length > SEARCH_THRESHOLD;
  const selected = options.find((item) => item.id === value) ?? options[0];
  const optionId = (index: number) => `${listId}-${index}`;

  function show() {
    setQuery("");
    const at = options.findIndex((item) => item.id === value);
    setActive(Math.max(at, 0));
    setOpen(true);
  }

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function pick(index: number) {
    const item = visible[index];
    if (!item) return;
    onChange(item.id);
    close(true);
  }

  // Focus the search field (or the list) when it opens, and bring the panel into view inside a scrolling sheet.
  useEffect(() => {
    if (!open) return;
    (withSearch ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [open, withSearch]);

  useEffect(() => {
    if (!open) return;
    document.getElementById(optionId(active))?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open]);

  function onKeyDown(event: KeyboardEvent) {
    const last = visible.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((index) => Math.min(index + 1, last));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((index) => Math.max(index - 1, 0));
        break;
      case "Home":
        if (!withSearch) {
          event.preventDefault();
          setActive(0);
        }
        break;
      case "End":
        if (!withSearch) {
          event.preventDefault();
          setActive(last);
        }
        break;
      case "Enter":
        // Never submits the form around the picker.
        event.preventDefault();
        pick(active);
        break;
      case "Escape":
        // Closes the list only; the sheet around it stays.
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
    }
  }

  function onBlur(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && (panelRef.current?.contains(next) || next === triggerRef.current)) return;
    setOpen(false);
  }

  function onTriggerKeyDown(event: KeyboardEvent) {
    if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      show();
    }
  }

  const Icon = selected && selected.id === "" && selected.name === "Stash" ? StashIcon : FolderIcon;

  return (
    <div>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={cn(formControl(), trigger())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={onTriggerKeyDown}
        onBlur={onBlur}
      >
        <span className={triggerText()}>
          <Icon size={16} aria-hidden="true" className={optionIcon()} />
          <span className={triggerName()}>{selected?.name ?? ""}</span>
          {selected?.parent ? <span className={triggerHint()}>in {selected.parent}</span> : null}
        </span>
        <ChevronsUpDown size={16} aria-hidden="true" className={optionIcon()} />
      </button>

      {open ? (
        <div ref={panelRef} className={panel()} onKeyDown={onKeyDown} onBlur={onBlur}>
          {withSearch ? (
            <input
              ref={searchRef}
              type="search"
              className={formControl()}
              placeholder="Search folders"
              aria-label="Search folders"
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={visible.length ? optionId(active) : undefined}
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="done"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
            />
          ) : null}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Folders"
            tabIndex={withSearch ? -1 : 0}
            aria-activedescendant={withSearch || !visible.length ? undefined : optionId(active)}
            className={list()}
          >
            {visible.map((item, index) => (
              <li
                key={item.id || "default"}
                id={optionId(index)}
                role="option"
                aria-selected={item.id === (selected?.id ?? "")}
                data-active={index === active}
                className={optionClass()}
                // The tree is indented; a search shows flat results with their path.
                style={{ paddingLeft: searching ? 12 : 12 + item.depth * 16 }}
                // Keep focus where it is, so the picker does not close before the click lands.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(index)}
                onMouseMove={() => index !== active && setActive(index)}
              >
                {item.id === "" && item.name === "Stash" ? (
                  <StashIcon size={16} aria-hidden="true" className={optionIcon()} />
                ) : (
                  <FolderIcon size={16} aria-hidden="true" className={optionIcon()} />
                )}
                <span className={optionText()}>
                  <span className={optionName()}>{item.name}</span>
                  {searching && item.parent ? <span className={optionPath()}>{item.parent}</span> : null}
                </span>
                {item.id === (selected?.id ?? "") ? <Check size={16} aria-hidden="true" className={optionCheck()} /> : null}
              </li>
            ))}
            {visible.length === 0 ? <li className={empty()}>No folder matches “{query.trim()}”.</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
