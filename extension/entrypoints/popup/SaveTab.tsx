import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BookmarkCheck, BookmarkPlus, ExternalLink, Layers } from "lucide-react";
import { getConfig } from "../../src/lib/config";
import { readFolders } from "../../src/lib/folderCache";
import { buildTree, flatten, pathOf, type VaultFolder } from "../../src/lib/folderTree";
import { editBookmark, findSaved, parseTags, saveWithDetails, type SavedBookmark } from "../../src/lib/saved";
import { isSyncableUrl } from "../../src/lib/sync/url";
import { isPaired } from "../../src/lib/vault";
import { injectResult } from "../../src/lib/toast/show";
import { libraryUrl } from "../../src/lib/libraryUrl";
import { TagsField } from "../../src/ui/TagsField";

type Page = { url: string; title: string; tabId?: number };
/** Save closes the popup (the page shows the result); Save and open also opens the bookmark in the vault. */
type Intent = "close" | "open";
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
  const [intent, setIntent] = useState<Intent>("close");
  const [serverUrl, setServerUrl] = useState("");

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
      setServerUrl(config.serverUrl);
      setFolders(cache.folders);
      const stash = cache.folders.find((folder) => folder.systemKind === "stash");
      setFolderId(stash?.id ?? "");
      const current = { url: tab?.url ?? "", title: tab?.title ?? "", tabId: tab?.id };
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
    // The button pressed; Enter in a field counts as Save.
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const chosen: Intent = submitter?.dataset.intent === "open" ? "open" : "close";
    setIntent(chosen);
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
      void browser.runtime.sendMessage({ type: "after-save" }).catch(() => undefined);
      if (chosen === "open") {
        // Save and open: the bookmark's folder in the vault, in a new tab, then the popup closes.
        const fresh = await findSaved(page.url);
        await browser.tabs.create({ url: libraryUrl(serverUrl, fresh?.folderId ?? (folderId || "stash")), active: true });
        window.close();
        return;
      }
      // Save: the page shows the result and the popup closes. A page that cannot show it
      // (a store, a PDF viewer) keeps the popup open with the result instead.
      if (await injectResult(result, { id: page.tabId, url: page.url })) {
        window.close();
        return;
      }
      setOutcome({ ok: true, text: result.message });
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
          {options.length === 0 ? <option value="">Stash</option> : null}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <TagsField id="save-tags" value={tags} onChange={setTags} disabled={!saveable} />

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
        <button className="button primary" type="submit" data-intent="close" disabled={busy || !saveable || checking}>
          <BookmarkPlus size={15} aria-hidden="true" />
          {busy && intent === "close" ? "Saving…" : saved ? "Update" : "Save"}
        </button>
        <button className="button" type="submit" data-intent="open" disabled={busy || !saveable || checking}>
          <ExternalLink size={15} aria-hidden="true" />
          {busy && intent === "open" ? "Saving…" : saved ? "Update and open" : "Save and open"}
        </button>
        <button className="button" type="button" onClick={onSaveAll}>
          <Layers size={15} aria-hidden="true" />
          Save all tabs
        </button>
      </div>
    </form>
  );
}
