import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BookmarkCheck, BookmarkPlus, Layers } from "lucide-react";
import { getConfig } from "../../src/lib/config";
import { readFolders } from "../../src/lib/folderCache";
import { buildTree, flatten, pathOf, type VaultFolder } from "../../src/lib/folderTree";
import { editBookmark, findSaved, parseTags, saveWithDetails, type SavedBookmark } from "../../src/lib/saved";
import { isSyncableUrl } from "../../src/lib/sync/url";
import { isPaired } from "../../src/lib/vault";

type Page = { url: string; title: string };
type Outcome = { ok: boolean; text: string } | null;

export function SaveTab({ onOpenOptions, onSaveAll }: { onOpenOptions: () => void; onSaveAll: () => void }) {
  const [paired, setPaired] = useState<boolean | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [saved, setSaved] = useState<SavedBookmark | null>(null);
  const [checking, setChecking] = useState(true);
  const [title, setTitle] = useState("");
  const [folderId, setFolderId] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);

  useEffect(() => {
    void (async () => {
      // `?tab=<id>` lets the popup page be opened in a tab and still describe another tab; the browser's own popup has no such parameter.
      const forced = new URLSearchParams(window.location.search).get("tab");
      const [config, cache, [active]] = await Promise.all([
        getConfig(),
        readFolders(),
        browser.tabs.query({ active: true, currentWindow: true }),
      ]);
      const tab = forced && /^\d+$/.test(forced) ? await browser.tabs.get(Number(forced)).catch(() => active) : active;
      setPaired(isPaired(config));
      setFolders(cache.folders);
      const inbox = cache.folders.find((folder) => folder.systemKind === "inbox");
      setFolderId(inbox?.id ?? "");
      const current = { url: tab?.url ?? "", title: tab?.title ?? "" };
      setPage(current);
      setTitle(current.title);
      if (isPaired(config) && isSyncableUrl(current.url)) {
        const existing = await findSaved(current.url);
        if (existing) fill(existing);
      }
      setChecking(false);
    })();
  }, []);

  function fill(existing: SavedBookmark) {
    setSaved(existing);
    setTitle(existing.title);
    setFolderId(existing.folderId);
    setTags(existing.tags.map((tag) => tag.name).join(", "));
    setNotes(existing.description);
  }

  const options = useMemo(
    () => flatten(buildTree(folders)).map((node) => ({ id: node.id, label: pathOf(folders, node.id) })),
    [folders],
  );

  const saveable = Boolean(page && isSyncableUrl(page.url));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!page || !saveable) return;
    setBusy(true);
    setOutcome(null);
    try {
      const details = { title, folderId, notes, tags: parseTags(tags) };
      const result = saved
        ? await editBookmark(saved.id, details)
        : await saveWithDetails(page.url, details);
      if (result.status === "failed") {
        setOutcome({ ok: false, text: result.message });
        return;
      }
      setOutcome({ ok: true, text: result.message });
      void browser.runtime.sendMessage({ type: "after-save" }).catch(() => undefined);
      const fresh = await findSaved(page.url);
      if (fresh) fill(fresh);
    } finally {
      setBusy(false);
    }
  }

  if (paired === false) {
    return (
      <section className="stack" aria-label="Save this page">
        <p className="muted">Pair this browser with your vault to start saving.</p>
        <button className="button primary" type="button" onClick={onOpenOptions}>
          Open Options
        </button>
      </section>
    );
  }

  return (
    <form className="stack" onSubmit={submit} aria-label="Save this page">
      {checking ? (
        <p className="chip" role="status">
          Checking the vault…
        </p>
      ) : saved ? (
        <p className="chip chip--saved" role="status" data-testid="already-saved">
          <BookmarkCheck size={14} aria-hidden="true" />
          Saved in {saved.folderName}
        </p>
      ) : saveable ? (
        <p className="chip" role="status">
          Not saved yet
        </p>
      ) : (
        <p className="chip" role="status">
          This page cannot be saved. Only http and https pages can.
        </p>
      )}

      <div className="field">
        <label htmlFor="save-title">Title</label>
        <input
          id="save-title"
          className="input"
          value={title}
          disabled={!saveable}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="save-folder">Folder</label>
        <select
          id="save-folder"
          className="input"
          value={folderId}
          disabled={!saveable}
          onChange={(event) => setFolderId(event.target.value)}
        >
          {options.length === 0 ? <option value="">Inbox</option> : null}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="save-tags">Tags</label>
        <input
          id="save-tags"
          className="input"
          value={tags}
          placeholder="reading, go"
          disabled={!saveable}
          onChange={(event) => setTags(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="save-notes">Notes</label>
        <textarea
          id="save-notes"
          className="input input--area"
          rows={2}
          value={notes}
          disabled={!saveable}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>

      {outcome ? (
        <p className={outcome.ok ? "result" : "error"} role={outcome.ok ? "status" : "alert"} data-testid="save-result">
          <strong>{outcome.ok ? "Saved." : "Failed."}</strong> {outcome.text}
        </p>
      ) : null}

      <div className="actions">
        <button className="button primary" type="submit" disabled={busy || !saveable || checking}>
          <BookmarkPlus size={15} aria-hidden="true" />
          {busy ? "Saving…" : saved ? "Update" : "Save"}
        </button>
        <button className="button" type="button" onClick={onSaveAll}>
          <Layers size={15} aria-hidden="true" />
          Save all tabs
        </button>
      </div>
    </form>
  );
}
