import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronRight, FolderPlus } from "lucide-react";
import { readFolders, refreshFolders } from "../../src/lib/folderCache";
import { createFolder } from "../../src/lib/folders";
import {
  buildTree,
  flatten,
  folderNameProblem,
  pathOf,
  type FolderNode,
  type VaultFolder,
} from "../../src/lib/folderTree";
import { parsePickerQuery, type LinkPickerArgs } from "../../src/lib/picker";
import { saveLink } from "../../src/lib/save";
import { showResult } from "../../src/lib/toast/show";
import { SaveAllPanel } from "../../src/ui/SaveAllPanel";
import { TagsField } from "../../src/ui/TagsField";
import { parseTags } from "../../src/lib/saved";

function hostOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

export function Picker() {
  const args = useMemo(() => parsePickerQuery(window.location.search), []);
  if (!args) {
    return (
      <main className="picker">
        <p className="error" role="alert">
          Open this window from the right-click menu on a page or link.
        </p>
      </main>
    );
  }
  if (args.mode === "tabs") {
    return (
      <main className="picker">
        <SaveAllPanel windowId={args.windowId} toast onDone={() => window.close()} />
      </main>
    );
  }
  return <FolderPicker args={args} />;
}

function FolderPicker({ args }: { args: LinkPickerArgs }) {
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(args.mode === "new");
  const [parentId, setParentId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tags, setTags] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const treeRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    void (async () => {
      const cached = await readFolders();
      setFolders(cached.folders);
      setLoaded(true);
      const fresh = await refreshFolders();
      if (fresh) setFolders(fresh.folders);
    })();
  }, []);

  const tree = useMemo(() => buildTree(folders), [folders]);
  const all = useMemo(() => flatten(tree), [tree]);
  const byId = useMemo(() => new Map(all.map((node) => [node.id, node])), [all]);

  // Start on Stash (or the first folder), with the top level open.
  useEffect(() => {
    if (!loaded || selected !== null || all.length === 0 || args.mode === "new") return;
    const stash = all.find((node) => node.systemKind === "stash") ?? all[0];
    if (stash) setSelected(stash.id);
  }, [loaded, all, selected, args]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") window.close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (creating) nameRef.current?.focus();
    else searchRef.current?.focus();
  }, [creating, loaded]);

  const searching = query.trim() !== "";
  const rows: FolderNode[] = useMemo(() => {
    if (searching) {
      const needle = query.trim().toLowerCase();
      return all.filter((node) => node.name.toLowerCase().includes(needle));
    }
    const visible: FolderNode[] = [];
    const walk = (nodes: FolderNode[]) => {
      for (const node of nodes) {
        visible.push(node);
        if (expanded.has(node.id)) walk(node.children);
      }
    };
    walk(tree);
    return visible;
  }, [all, tree, expanded, query, searching]);

  const parentNode = parentId ? (byId.get(parentId) ?? null) : null;
  const siblings = folders.filter((folder) => (folder.parentId ?? null) === (parentNode?.id ?? null));
  const problem = creating ? folderNameProblem(name, parentNode, siblings) : null;
  const selectedPath = selected ? pathOf(folders, selected) : "";

  function select(id: string) {
    setSelected(id);
    setError("");
    if (creating) setParentId(id);
  }

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function deliver(folderId: string | undefined) {
    const result = await saveLink({ url: args.url, title: args.title, folderId, tags: parseTags(tags) });
    if (result.status === "failed") {
      setError(result.message);
      return false;
    }
    const tab = args.tabId === undefined ? undefined : await browser.tabs.get(args.tabId).catch(() => undefined);
    await showResult(result, tab).catch(() => undefined);
    void browser.runtime.sendMessage({ type: "after-save" }).catch(() => undefined);
    window.close();
    return true;
  }

  async function saveHere() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await deliver(selected);
    } finally {
      setBusy(false);
    }
  }

  async function createAndSave() {
    setTouched(true);
    if (problem) {
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await createFolder(name, parentId);
      if (!created.ok) {
        setError(created.message);
        return;
      }
      const fresh = await refreshFolders();
      if (fresh) setFolders(fresh.folders);
      setSelected(created.folder.id);
      setCreating(false);
      setName("");
      const saved = await deliver(created.folder.id);
      if (!saved) setError((current) => `The folder was created, but the link was not saved. ${current}`);
    } finally {
      setBusy(false);
    }
  }

  function onTreeKey(event: KeyboardEvent<HTMLUListElement>) {
    if (rows.length === 0) return;
    const index = rows.findIndex((node) => node.id === selected);
    const current = rows[index];
    const move = (to: number) => {
      const target = rows[Math.max(0, Math.min(rows.length - 1, to))];
      if (target) select(target.id);
    };
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(index < 0 ? 0 : index - 1);
        break;
      case "Home":
        event.preventDefault();
        move(0);
        break;
      case "End":
        event.preventDefault();
        move(rows.length - 1);
        break;
      case "ArrowRight":
        if (current && current.children.length > 0 && !expanded.has(current.id)) {
          event.preventDefault();
          toggle(current.id);
        }
        break;
      case "ArrowLeft":
        if (current && expanded.has(current.id)) {
          event.preventDefault();
          toggle(current.id);
        } else if (current?.parentId) {
          event.preventDefault();
          select(current.parentId);
        }
        break;
      case "Enter":
        event.preventDefault();
        if (!creating) void saveHere();
        break;
    }
  }

  return (
    <main className="picker">
      <header className="picker__head">
        <h1 className="picker__title">{creating && args.mode === "new" ? "New folder" : "Save to a folder"}</h1>
        <span className="picker__target mono">{hostOf(args.url)}</span>
      </header>

      <input
        ref={searchRef}
        className="input"
        type="search"
        aria-label="Search folders"
        placeholder="Search folders"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <ul
        ref={treeRef}
        className="tree"
        role="tree"
        aria-label="Folders"
        tabIndex={0}
        aria-activedescendant={selected ? `row-${selected}` : undefined}
        onKeyDown={onTreeKey}
      >
        {rows.length === 0 ? (
          <li className="empty" role="none">
            {!loaded
              ? "Loading folders…"
              : searching
                ? "No folder matches."
                : "No folders yet. Pair this browser and sync, or create one below."}
          </li>
        ) : null}
        {rows.map((node) => {
          const hasChildren = node.children.length > 0;
          const open = expanded.has(node.id);
          return (
            <li
              key={node.id}
              id={`row-${node.id}`}
              className="row"
              role="treeitem"
              aria-level={searching ? 1 : node.depth + 1}
              aria-selected={selected === node.id}
              aria-expanded={!searching && hasChildren ? open : undefined}
              style={{ paddingLeft: `calc(var(--space-1) + ${searching ? 0 : node.depth} * 16px)` }}
              onClick={() => select(node.id)}
              onDoubleClick={() => !creating && void saveHere()}
            >
              {!searching && hasChildren ? (
                <button
                  type="button"
                  className="row__twist"
                  tabIndex={-1}
                  aria-label={`${open ? "Collapse" : "Expand"} ${node.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggle(node.id);
                  }}
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              ) : (
                <span className="row__spacer" aria-hidden="true" />
              )}
              <span className="row__name">
                {node.name}
                {searching && node.parentId ? (
                  <span className="row__path">{pathOf(folders, node.parentId)}</span>
                ) : null}
              </span>
              <span className="row__count mono">{node.count}</span>
            </li>
          );
        })}
      </ul>

      <TagsField id="picker-tags" value={tags} onChange={setTags} disabled={busy} />

      {creating ? (
        <form
          className="create"
          onSubmit={(event) => {
            event.preventDefault();
            void createAndSave();
          }}
        >
          <div className="field">
            <label htmlFor="folder-name">Folder name</label>
            <input
              id="folder-name"
              ref={nameRef}
              className="input"
              value={name}
              maxLength={200}
              autoComplete="off"
              aria-invalid={touched && problem ? true : undefined}
              aria-describedby="folder-help"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="create__inside" id="folder-help">
            <span className="muted">
              Inside <strong>{parentNode ? pathOf(folders, parentNode.id) : "the top level"}</strong>
            </span>
            {parentNode ? (
              <button type="button" className="link" onClick={() => setParentId(null)}>
                Use top level
              </button>
            ) : (
              <span className="muted">Pick a folder above to nest it</span>
            )}
          </div>
          {touched && problem ? (
            <span className="error" role="alert">
              {problem}
            </span>
          ) : null}
          <div className="picker__actions">
            {args.mode === "choose" ? (
              <button type="button" className="button" onClick={() => setCreating(false)} disabled={busy}>
                Cancel
              </button>
            ) : (
              <button type="button" className="button" onClick={() => window.close()} disabled={busy}>
                Cancel
              </button>
            )}
            <button type="submit" className="button primary" disabled={busy}>
              {busy ? "Saving…" : "Create folder and save"}
            </button>
          </div>
        </form>
      ) : (
        <div className="picker__actions">
          <button type="button" className="button" onClick={() => { setCreating(true); setParentId(selected); }} disabled={busy}>
            <FolderPlus size={15} aria-hidden="true" />
            New folder
          </button>
          <button type="button" className="button primary" onClick={() => void saveHere()} disabled={busy || !selected}>
            {busy ? "Saving…" : selected ? `Save to ${selectedPath}` : "Pick a folder"}
          </button>
        </div>
      )}

      {error ? (
        <p className="error" role="alert" style={{ margin: 0 }}>
          Failed. {error}
        </p>
      ) : null}
    </main>
  );
}
